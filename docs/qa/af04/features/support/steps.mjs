import { Given, When, Then, Before, After, setDefaultTimeout } from '@cucumber/cucumber'
import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const WEB = 'http://127.0.0.1:5173'
const AUTH = 'http://127.0.0.1:54321'
const API = 'http://127.0.0.1:3000'
setDefaultTimeout(120_000)
function gate() {
  assert.equal(process.env.AF04_DISPOSABLE, 'YES_DISPOSABLE_ONLY', 'Disposable lab opt-in required')
  assert.equal(process.env.E2E_LOCAL_SUPABASE_URL, AUTH)
  assert.equal(process.env.VITE_SUPABASE_URL, AUTH)
  assert.equal(process.env.SUPABASE_URL, AUTH)
  assert.equal(process.env.VITE_TURNSTILE_SITE_KEY, '')
  assert.ok(process.env.E2E_LOCAL_ADMIN_KEY, 'Local admin key required')
}
function button(page, name) { return page.getByRole('button', { name, exact: true }) }
function heading(page, name) { return page.getByRole('heading', {name, exact:true}) }
function stage(page, n) { return expect(heading(page, `0${n} / 06`)).toBeVisible() }
async function admin(method, path='', body) {
  gate()
  const key = process.env.E2E_LOCAL_ADMIN_KEY
  const response = await fetch(AUTH+'/auth/v1/admin/users'+path, {
    method, redirect:'error', signal:AbortSignal.timeout(10_000),
    headers:{apikey:key, Authorization:'Bearer '+key, 'Content-Type':'application/json'},
    ...(body ? {body:JSON.stringify(body)} : {})
  })
  assert.ok(response.ok, `Local account ${method} failed: HTTP ${response.status}`)
  if (method==='POST') return response.json()
}
async function account(world) {
  const email=`adventure-bdd-${randomUUID()}@example.com`, password=`LocalOnly-${randomUUID()}-Aa1!`
  const data=await admin('POST','',{email,password,email_confirm:true})
  const id=data.id??data.user?.id
  assert.ok(id,'Local account ID missing')
  world.owned.push(id)
  return {email,password}
}
async function openPage(world) {
  const context=await world.browser.newContext({baseURL:WEB,reducedMotion:'reduce',serviceWorkers:'block'})
  await context.route('**/*', async route=>{
    const u=new URL(route.request().url())
    if (u.origin===WEB || u.origin===AUTH || ['blob:','data:'].includes(u.protocol)) await route.continue()
    else await route.abort()
  })
  const page=await context.newPage()
  return page
}
async function login(page, user) {
  await page.goto('/')
  await button(page,'PRESS START').click()
  await expect(page.getByLabel('Email',{exact:true})).toBeVisible()
  await button(page,'Português').click()
  await page.getByLabel('Email',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill(user.password)
  await button(page,'Entrar').click()
  await expect(heading(page,'MEU PERSONAGEM')).toBeVisible()
}
async function fill(page,name,revisit=false) {
  await button(page,'Criar Personagem').click(); await stage(page,1)
  await button(page,'Mago').click(); await page.getByLabel('NOME DO PERSONAGEM').fill(name)
  await button(page,'CONTINUAR').click(); await stage(page,2)
  await button(page,'Elfo').click(); await button(page,'Estudioso').click()
  if(revisit){
    await button(page,'VOLTAR').click(); await stage(page,1)
    // CharacterClassStep normalizes both initial and edited names to pt-BR uppercase.
    await expect(page.getByLabel('NOME DO PERSONAGEM')).toHaveValue(name.toLocaleUpperCase('pt-BR'))
    await expect(button(page,'Mago')).toHaveAttribute('aria-pressed','true')
    await button(page,'CONTINUAR').click(); await stage(page,2)
    await expect(button(page,'Elfo')).toHaveAttribute('aria-pressed','true')
    await expect(button(page,'Estudioso')).toHaveAttribute('aria-pressed','true')
  }
  await button(page,'CONTINUAR').click(); await stage(page,3)
  await button(page,'Espada').click(); await button(page,'Selo Arcano').click()
  await button(page,'CONTINUAR').click(); await stage(page,4)
  await button(page,'Corajoso').click(); await button(page,'Fogo').click()
  await button(page,'CONTINUAR').click(); await stage(page,5)
  await button(page,'Coruja').click(); await button(page,'Proteção').click()
  await button(page,'CONTINUAR').click(); await stage(page,6)
}
function isCharacterRequest(req,method){return new URL(req.url()).pathname==='/api/characters/me' && req.method()===method}
async function save(page, status, name) {
  const response=page.waitForResponse(r=>isCharacterRequest(r.request(),'PUT'))
  await button(page,'SALVAR').click()
  assert.equal((await response).status(),status)
  await expect(heading(page,name.toUpperCase())).toBeVisible()
}
async function deletionDialog(page){await button(page,'Excluir').click();await button(page,'EXCLUIR PERSONAGEM').click();await expect(heading(page,'EXCLUIR PERSONAGEM?')).toBeVisible()}
Before(async function({pickle}){
  gate();this.owned=[];this.puts=0;this.deletes=0
  if(pickle.tags.some(t=>t.name==='@ui')){
    this.browser=await chromium.launch({headless:true});this.page=await openPage(this)
    this.page.on('request',r=>{if(isCharacterRequest(r,'PUT'))this.puts++;if(isCharacterRequest(r,'DELETE'))this.deletes++})
  }
})
After(async function(){
  let failed=false
  try{await this.browser?.close()}catch{failed=true}
  for(const id of this.owned??[]){try{await admin('DELETE','/'+encodeURIComponent(id))}catch{failed=true}}
  assert.ok(!failed,'Disposable browser/account cleanup failed')
})
Given('a disposable account without a saved character',async function(){this.a=await account(this);await login(this.page,this.a);await expect(button(this.page,'Criar Personagem')).toBeVisible()})
Given('a disposable account with a saved character named {string}',async function(name){this.a=await account(this);await login(this.page,this.a);await fill(this.page,name);await save(this.page,201,name);this.name=name})
When('I complete the six stages for {string} and revisit an earlier stage',async function(name){this.name=name;await fill(this.page,name,true)})
Then('the draft is preserved and no save request has been made',async function(){await stage(this.page,6);await expect(button(this.page,'SALVAR')).toBeEnabled();assert.equal(this.puts,0)})
When('I explicitly save the character',async function(){await save(this.page,201,this.name);assert.equal(this.puts,1)})
Then('{string} remains visible after reload',async function(name){await this.page.reload();await expect(heading(this.page,name.toUpperCase())).toBeVisible()})
When('I change the name to {string} and cancel the edit',async function(name){
  const count=this.puts
  await button(this.page,'Editar').click(); await stage(this.page,1)
  await expect(this.page.getByLabel('NOME DO PERSONAGEM')).toHaveValue(this.name.toLocaleUpperCase('pt-BR'))
  await this.page.getByLabel('NOME DO PERSONAGEM').fill(name)
  await expect(this.page.getByLabel('NOME DO PERSONAGEM')).toHaveValue(name.toLocaleUpperCase('pt-BR'))
  await button(this.page,'VOLTAR').click()
  await expect(heading(this.page,this.name.toUpperCase())).toBeVisible();assert.equal(this.puts,count)
})
When('I edit the character name to {string} and save',async function(name){await button(this.page,'Editar').click();await this.page.getByLabel('NOME DO PERSONAGEM').fill(name);for(let i=1;i<=5;i++){await stage(this.page,i);await button(this.page,'CONTINUAR').click()}await stage(this.page,6);await save(this.page,200,name);this.name=name})
When('I open character deletion and cancel it',async function(){const count=this.deletes;await deletionDialog(this.page);await button(this.page,'CANCELAR').click();await expect(heading(this.page,this.name.toUpperCase())).toBeVisible();assert.equal(this.deletes,count)})
When('I confirm character deletion',async function(){const count=this.deletes;await deletionDialog(this.page);assert.equal(this.deletes,count);const response=this.page.waitForResponse(r=>isCharacterRequest(r.request(),'DELETE'));await button(this.page,'EXCLUIR DEFINITIVAMENTE').click();assert.equal((await response).status(),204);await expect(button(this.page,'Criar Personagem')).toBeVisible();assert.equal(this.deletes,count+1)})
Then('I can create another character after signing in again',async function(){
  await this.page.reload()
  await expect(button(this.page,'Criar Personagem')).toBeVisible()
  // App.tsx renders the empty-dashboard sign-out as a direct child of auth-success.
  const signOut=this.page.locator('.auth-success > button').and(button(this.page,'Sair'))
  await expect(signOut).toBeVisible()
  await signOut.click()
  await expect(button(this.page,'PRESS START')).toBeVisible()
  await login(this.page,this.a)
  await expect(button(this.page,'Criar Personagem')).toBeVisible()
})
When('a second disposable account signs in and saves {string}',async function(name){this.b=await account(this);this.pageB=await openPage(this);await login(this.pageB,this.b);await expect(button(this.pageB,'Criar Personagem')).toBeVisible();await expect(heading(this.pageB,this.name.toUpperCase())).toHaveCount(0);await fill(this.pageB,name);await save(this.pageB,201,name);this.nameB=name})
Then('both accounts see only their own saved character',async function(){await this.page.reload();await this.pageB.reload();await expect(heading(this.page,this.name.toUpperCase())).toBeVisible();await expect(heading(this.page,this.nameB.toUpperCase())).toHaveCount(0);await expect(heading(this.pageB,this.nameB.toUpperCase())).toBeVisible();await expect(heading(this.pageB,this.name.toUpperCase())).toHaveCount(0)})
Given('the isolated local API is available',async function(){gate();const r=await fetch(API+'/api/health',{redirect:'error',signal:AbortSignal.timeout(10_000)});assert.equal(r.status,200)})
When('a guest requests their character with {word} credentials',async function(kind){assert.ok(['missing','invalid'].includes(kind));const r=await fetch(API+'/api/characters/me',{redirect:'error',signal:AbortSignal.timeout(10_000),headers:kind==='invalid'?{Authorization:'Bearer invalid-local-token'}:{}});this.status=r.status})
Then('the API returns HTTP {int}',function(status){assert.equal(this.status,status)})
