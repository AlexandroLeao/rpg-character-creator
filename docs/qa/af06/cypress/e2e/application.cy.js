const WEB='http://127.0.0.1:5173';
const AUTH='http://127.0.0.1:54321';
const ENDPOINT=WEB+'/api/characters/me';
const exact=s=>new RegExp('^'+s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$');
const button=s=>cy.contains('button',exact(s));
const heading=s=>cy.contains('h1,h2,h3,h4,h5,h6',exact(s));
const stage=n=>{heading(`0${n} / 06`).should('be.visible');checkpoint('stage-'+n);};
const nameInput=()=>cy.get('#character-name');
const checkpoint=s=>cy.task('checkpoint',s,{log:false});
function login(){
 checkpoint('account-request');
 cy.task('newLocalAccount',null,{log:false}).then(({email,password})=>{
  checkpoint('account-created');cy.visit('/');checkpoint('page-visited');
  button('PRESS START').should('be.visible').click();checkpoint('start-clicked');
  // The locale control displays PT; its accessible name is Portuguese.
  cy.get('button[aria-label="Português"]').should('be.visible').click();
  cy.get('button[aria-label="Português"]').should('have.attr','aria-pressed','true');checkpoint('locale-selected');
  cy.get('#email').should('be.visible');checkpoint('login-form');
  cy.get('#email').type(email,{log:false});cy.get('#password').type(password,{log:false});button('Entrar').click();
  heading('MEU PERSONAGEM').should('be.visible');button('Criar Personagem').should('be.visible');checkpoint('login-complete');
 });
}
function create(name){
 button('Criar Personagem').click();stage(1);button('Mago').click();nameInput().clear().type(name);continueDraft();
}
function continueDraft(){
 button('CONTINUAR').click();stage(2);button('Elfo').click();button('Estudioso').click();
 button('CONTINUAR').click();stage(3);button('Espada').click();button('Selo Arcano').click();
 button('CONTINUAR').click();stage(4);button('Corajoso').click();button('Fogo').click();
 button('CONTINUAR').click();stage(5);button('Coruja').click();button('Proteção').click();
 button('CONTINUAR').click();stage(6);
}
function save(f,name,status){
 checkpoint('real-save-start');button('SALVAR').click();cy.wait('@putCharacter').then(({request,response})=>{
  expect(request.body).to.deep.equal({name:name.toUpperCase(),...f.selection});
  expect(response.statusCode).to.equal(status);expect(response.body.character.name).to.equal(name.toUpperCase());
 });heading(name.toUpperCase()).should('be.visible');checkpoint('real-save-complete');
}
describe('AF06 complementary UI',()=>{
 let readStatuses=null;
 beforeEach(()=>{
  readStatuses=null;
  // Deny non-loopback HTTP(S) from the application; not a host-wide firewall.
  checkpoint('hook-start');
  cy.intercept({url:'**',middleware:true},req=>{const u=new URL(req.url);if(![WEB,AUTH].includes(u.origin))req.destroy();});
  cy.intercept('PUT',ENDPOINT).as('putCharacter');
  cy.fixture('character').as('character');checkpoint('fixture-loaded');login();
 });
 afterEach(()=>{
  if(readStatuses===null)return;
  const observed=readStatuses.slice(0,20);
  if(!observed.length)checkpoint('read-no-completed-response');
  for(const status of observed)checkpoint(status===404?'read-http-404':status===200?'read-http-200':status===304?'read-http-304':status===401?'read-http-401':status===403?'read-http-403':status>=500&&status<600?'read-http-5xx':'read-http-other');
 });
 it('validates name boundaries and creates with real persistence',function(){
  checkpoint('case-start');const f=this.character;button('Criar Personagem').click();stage(1);button('CONTINUAR').should('be.disabled');
  button('Mago').click().should('have.attr','aria-pressed','true');
  for(const name of f.invalidNames){nameInput().clear().type(name);button('CONTINUAR').should('be.disabled');}
  nameInput().clear().type(f.longName).should('have.value',f.longName.slice(0,32));
  button('CONTINUAR').should('be.enabled');nameInput().clear().type(f.initialName).should('have.value',f.initialName.toUpperCase());
  continueDraft();save(f,f.initialName,201);cy.reload();heading(f.initialName.toUpperCase()).should('be.visible');
 });
 it('cancels an edit then persists a deliberate update',function(){
  checkpoint('case-start');const f=this.character;create(f.initialName);save(f,f.initialName,201);
  button('Editar').click();stage(1);nameInput().should('have.value',f.initialName.toUpperCase()).clear().type(f.cancelledName);
  button('VOLTAR').click();heading(f.initialName.toUpperCase()).should('be.visible');cy.get('@putCharacter.all').should('have.length',1);
  button('Editar').click();stage(1);nameInput().clear().type(f.editedName);
  for(let n=1;n<=5;n++){stage(n);button('CONTINUAR').click();}stage(6);
  save(f,f.editedName,200);cy.reload();heading(f.editedName.toUpperCase()).should('be.visible');cy.get('@putCharacter.all').should('have.length',2);
 });
 it('shows a stubbed validation error without saving the draft',function(){
  checkpoint('case-start');const f=this.character;create(f.initialName);
  // Explicit stub: this request never reaches the real API.
  cy.intercept('PUT',ENDPOINT,{statusCode:400,body:{error:'Synthetic validation failure'}}).as('invalidSave');
  checkpoint('stub-save-start');button('SALVAR').click();cy.wait('@invalidSave').its('response.statusCode').should('eq',400);
  cy.get('[role="alert"]').should('contain.text','Alguma informação do personagem é inválida');button('SALVAR').should('be.enabled');stage(6);
  checkpoint('stub-error-visible');
  // Spy on real reads only. React StrictMode can abort the first mount's GET.
  readStatuses=[];
  cy.intercept('GET',ENDPOINT,req=>{
   req.on('after:response',res=>{if(readStatuses.length<20)readStatuses.push(res.statusCode);});
  }).as('realRead');
  checkpoint('read-spy-ready');cy.reload();checkpoint('read-reloaded');
  button('Criar Personagem').should('be.visible');checkpoint('read-empty-dashboard');
  cy.get('@realRead.all').should(interceptions=>{
   expect(interceptions.some(entry=>entry.response?.statusCode===404),'completed real GET returned 404').to.equal(true);
  });checkpoint('read-404-confirmed');
 });
});
