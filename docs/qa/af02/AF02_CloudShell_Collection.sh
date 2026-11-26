#!/usr/bin/env bash
# Adventure Files AF-02: disposable cloud-shell laboratory; no hosted writes or CI.
set -Eeuo pipefail
umask 077
EXPECTED=d1167db0551160bdb1d29d6bb5500025e04df0fc
REPO=https://github.com/AlexandroLeao/rpg-character-creator.git
work=$(mktemp -d /tmp/adventure-files-af02-lab.XXXXXXXX)
project="af02-qa-$(basename "$work" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9' | tail -c 9)"
stack_attempted=0
stage=preflight
cleanup() {
  rc=$?; trap - EXIT; set +e
  if [[ $stack_attempted == 1 ]]; then
    echo '=== Encerrando apenas o Supabase descartavel desta execucao ==='
    (cd "$work/repo"; if supabase stop --help 2>/dev/null | grep -q -- '--no-backup'; then timeout 120 supabase stop --no-backup > "$work/stop.log" 2>&1; else timeout 120 supabase stop > "$work/stop.log" 2>&1; fi)
    if [[ $? != 0 ]]; then echo "AVISO: cleanup do stack nao confirmado; ID local: $project. Nao use prune ou stop --all."; rc=1; fi
  fi
  if [[ $rc != 0 ]]; then echo "AF02 INTERROMPIDO/REPROVADO | etapa=$stage | codigo=$rc"; docker ps --format 'table {{.Names}}\t{{.Status}}' 2>/dev/null || true; df -h / /tmp; fi
  rm -rf -- "$work"
  echo 'Arquivos temporarios removidos; imagens Docker podem permanecer em cache.'
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
export npm_config_cache="$work/npm-cache" CI=true
# No tokens, remote project credentials, or proxies inherited into this isolated run.
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY POSTMAN_API_KEY NODE_OPTIONS NODE_USE_ENV_PROXY SUPABASE_SERVICES_HOSTNAME SUPABASE_HOME DOCKER_HOST DOCKER_CONTEXT
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
cd "$work"
echo '=== AF02 | preflight (somente leitura) ==='
docker info --format 'Docker engine: {{.ServerVersion}}'
docker system df
df -h / /tmp
[[ -z $(docker ps -q) ]] || { echo 'Ha containers ativos; interrompido para nao interferir.'; exit 2; }
[[ $(df -Pk /tmp | awk 'NR==2 {print $4}') -ge 7340032 ]] || { echo 'Menos de 7 GiB livres antes do download; interrompido.'; exit 2; }
if command -v ss >/dev/null; then
  if ss -ltnH | awk '{print $4}' | grep -Eq ':(3000|5432[1-9]|54330)$'; then echo 'Portas de laboratorio ocupadas; interrompido.'; exit 2; fi
fi
case "$(uname -m)" in x86_64) nodearch=x64; sbarch=amd64;; aarch64|arm64) nodearch=arm64; sbarch=arm64;; *) echo 'Arquitetura nao suportada'; exit 2;; esac
stage=node24
echo '=== Node 24.22.3 temporario, checksum oficial ==='
nodefile="node-v24.22.3-linux-$nodearch.tar.xz"; dist=https://nodejs.org/dist/v24.22.3
curl -fsSL --retry 2 "$dist/SHASUMS256.txt" -o node-checksums.txt
awk -v f="$nodefile" '$2==f {print $1 "  " $2}' node-checksums.txt > node.sha256
[[ $(wc -l < node.sha256) == 1 ]]
curl -fsSL --retry 2 "$dist/$nodefile" -o "$nodefile"
sha256sum -c node.sha256; tar -xJf "$nodefile"; rm "$nodefile"
export PATH="$work/${nodefile%.tar.xz}/bin:$work/bin:$PATH"; hash -r
[[ $(node --version) == v24.22.3 ]]; node --version; npm --version
stage=checkout
git clone --depth 1 --branch main "$REPO" repo
[[ $(git -C repo rev-parse HEAD) == "$EXPECTED" ]] || { echo 'HEAD mudou; interrompido para revisao.'; exit 2; }
echo "BASELINE=$EXPECTED"
# Only the disposable checkout receives this unique local project ID.
[[ $(cat repo/supabase/config.toml | grep '^project_id =') == 'project_id = "rpg-character-creator"' ]]
sed -i "s/^project_id = .*/project_id = \"$project\"/" repo/supabase/config.toml
stage=dependencies
npm ci --prefix repo/api --no-audit --no-fund
npm run build --prefix repo/api
npm install --prefix "$work/tools" --no-save --no-package-lock --no-audit --no-fund --ignore-scripts newman@6.2.1
stage=supabase_cli
echo '=== Supabase CLI 2.122.0 temporario, checksum oficial ==='
sbfile="supabase_2.122.0_linux_$sbarch.tar.gz"; sbbase=https://github.com/supabase/cli/releases/download/v2.122.0
mkdir "$work/bin"
curl -fsSL --retry 2 "$sbbase/checksums.txt" -o sb-checksums.txt
awk -v f="$sbfile" '$2==f {print $1 "  " $2}' sb-checksums.txt > sb.sha256
[[ $(wc -l < sb.sha256) == 1 ]]
curl -fsSL --retry 2 "$sbbase/$sbfile" -o "$sbfile"
sha256sum -c sb.sha256; tar -xzf "$sbfile" -C "$work/bin" supabase; rm "$sbfile"
supabase --version
stage=supabase_start
cd "$work/repo"
# Required: PostgreSQL, Auth, PostgREST, Kong. Optional services omitted to save disk.
# No login/link, no hosted config, no public port forwarding.
stack_attempted=1
echo "=== Iniciando stack descartavel $project (sem Studio/Realtime/Edge) ==="
if ! timeout 1200 supabase start -x studio,imgproxy,realtime,edge-runtime,vector,postgres-meta,mailpit > "$work/start.log" 2>&1; then
  echo 'Falha/timeout ao iniciar Supabase. Diagnostico filtrado (sem chaves):'
  grep -Ei 'no space left on device|unknown flag|invalid container|not enough disk|failed to pull|context deadline exceeded|address already in use' "$work/start.log" | cut -c1-180 | tail -8 || true
  exit 3
fi
stage=local_status
supabase status -o env > "$work/status.env" 2> "$work/status.err"
echo 'Supabase local iniciado; credenciais nao exibidas.'
cd "$work"
cat > collection.json <<'COLLECTION_JSON'
{
  "info": {
    "name": "Adventure Files — AF-02 | QA local",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    "description": "Draft 0.1 based on api/openapi.json at d1167db0551160bdb1d29d6bb5500025e04df0fc. 22 ordered requests; 2 Supabase login prerequisites separate from the 5 Express operations. Not executed. Only fresh local disposable users; no hosted targets. Jira AF-5 / GitHub #54."
  },
  "item": [
    {
      "name": "01 — Health",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/health\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 200\", () => pm.response.to.have.status(200));",
              "pm.test(\"Contrato health\", () => { const b=pm.response.json(); pm.expect(b).to.deep.eql({status:\"ok\",service:\"rpg-character-creator-api\"}); });"
            ]
          }
        }
      ],
      "request": {
        "method": "GET",
        "header": [],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/health",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "02 — GET sem token",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 401\", () => pm.response.to.have.status(401));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "GET",
        "header": [],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "03 — GET token inválido",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 401\", () => pm.response.to.have.status(401));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "GET",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{invalid_token}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "04 — PUT sem token",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 401\", () => pm.response.to.have.status(401));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "PUT",
        "header": [
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"name\": \"AF QA Alpha\",\n  \"characterClass\": \"mage\",\n  \"ancestry\": \"elf\",\n  \"background\": \"scholar\",\n  \"weapon\": \"staff\",\n  \"artifact\": \"moon-crystal\",\n  \"personality\": \"curious\",\n  \"aura\": \"arcane\",\n  \"companion\": \"owl\",\n  \"motivation\": \"knowledge\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "05 — DELETE personagem sem token",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 401\", () => pm.response.to.have.status(401));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "DELETE",
        "header": [],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "06 — DELETE conta sem token",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/account/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 401\", () => pm.response.to.have.status(401));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "DELETE",
        "header": [
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/account/me",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"password\": \"fictional-placeholder\",\n  \"confirmation\": \"DELETE\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "07 — Login local A",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:54321/auth/v1/token?grant_type=password\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"local_publishable_key\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: local_publishable_key\"); }",
              "if (!pm.environment.get(\"email_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: email_a\"); }",
              "if (!pm.environment.get(\"password_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: password_a\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 200\", () => pm.response.to.have.status(200));",
              "if (pm.response.code === 200) { const b=pm.response.json(); pm.test(\"Token e identidade presentes\", () => { pm.expect(b.access_token).to.be.a(\"string\").and.not.empty; pm.expect(b.user.email).to.eql(pm.environment.get(\"email_a\")); }); if (b.user?.email === pm.environment.get(\"email_a\")) pm.environment.set(\"token_a\",b.access_token); }"
            ]
          }
        }
      ],
      "request": {
        "method": "POST",
        "header": [
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          },
          {
            "key": "apikey",
            "value": "{{local_publishable_key}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:54321/auth/v1/token?grant_type=password",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"email\": \"{{email_a}}\",\n  \"password\": \"{{password_a}}\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "08 — Login local B",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:54321/auth/v1/token?grant_type=password\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"local_publishable_key\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: local_publishable_key\"); }",
              "if (!pm.environment.get(\"email_b\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: email_b\"); }",
              "if (!pm.environment.get(\"password_b\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: password_b\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 200\", () => pm.response.to.have.status(200));",
              "if (pm.response.code === 200) { const b=pm.response.json(); pm.test(\"Token e identidade presentes\", () => { pm.expect(b.access_token).to.be.a(\"string\").and.not.empty; pm.expect(b.user.email).to.eql(pm.environment.get(\"email_b\")); }); if (b.user?.email === pm.environment.get(\"email_b\")) pm.environment.set(\"token_b\",b.access_token); }"
            ]
          }
        }
      ],
      "request": {
        "method": "POST",
        "header": [
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          },
          {
            "key": "apikey",
            "value": "{{local_publishable_key}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:54321/auth/v1/token?grant_type=password",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"email\": \"{{email_b}}\",\n  \"password\": \"{{password_b}}\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "09 — A sem personagem",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_a\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 404\", () => pm.response.to.have.status(404));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "GET",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_a}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "10 — A cria personagem",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_a\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 201\", () => pm.response.to.have.status(201));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Personagem criado\", () => {const c=pm.response.json().character; pm.expect(c.name).to.eql(\"AF QA Alpha\"); pm.expect(c.id).to.be.a(\"string\"); pm.expect(c).not.to.have.property(\"user_id\"); pm.environment.set(\"character_a_id\",c.id);});"
            ]
          }
        }
      ],
      "request": {
        "method": "PUT",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_a}}",
            "type": "text"
          },
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"name\": \"AF QA Alpha\",\n  \"characterClass\": \"mage\",\n  \"ancestry\": \"elf\",\n  \"background\": \"scholar\",\n  \"weapon\": \"staff\",\n  \"artifact\": \"moon-crystal\",\n  \"personality\": \"curious\",\n  \"aura\": \"arcane\",\n  \"companion\": \"owl\",\n  \"motivation\": \"knowledge\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "11 — B não enxerga personagem A",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_b\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_b\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 404\", () => pm.response.to.have.status(404));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "GET",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_b}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "12 — A leitura",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_a\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 200\", () => pm.response.to.have.status(200));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Identidade preservada\", () => {const c=pm.response.json().character; pm.expect(c.id).to.eql(pm.environment.get(\"character_a_id\")); pm.expect(c.name).to.eql(\"AF QA Alpha\");});"
            ]
          }
        }
      ],
      "request": {
        "method": "GET",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_a}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "13 — A nome inválido",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_a\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 400\", () => pm.response.to.have.status(400));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));",
              "pm.test(\"Validação de nome\", () => pm.expect(pm.response.json().details).to.have.property(\"name\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "PUT",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_a}}",
            "type": "text"
          },
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"name\": \"X\",\n  \"characterClass\": \"mage\",\n  \"ancestry\": \"elf\",\n  \"background\": \"scholar\",\n  \"weapon\": \"staff\",\n  \"artifact\": \"moon-crystal\",\n  \"personality\": \"curious\",\n  \"aura\": \"arcane\",\n  \"companion\": \"owl\",\n  \"motivation\": \"knowledge\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "14 — A campo de propriedade proibido",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_a\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 400\", () => pm.response.to.have.status(400));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));",
              "pm.test(\"Campo extra rejeitado\", () => pm.expect(pm.response.json().details).to.have.property(\"body\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "PUT",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_a}}",
            "type": "text"
          },
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"name\": \"AF QA Alpha\",\n  \"characterClass\": \"mage\",\n  \"ancestry\": \"elf\",\n  \"background\": \"scholar\",\n  \"weapon\": \"staff\",\n  \"artifact\": \"moon-crystal\",\n  \"personality\": \"curious\",\n  \"aura\": \"arcane\",\n  \"companion\": \"owl\",\n  \"motivation\": \"knowledge\",\n  \"user_id\": \"11111111-1111-4111-8111-111111111111\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "15 — A edita personagem",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_a\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 200\", () => pm.response.to.have.status(200));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Mesmo personagem editado\", () => {const c=pm.response.json().character; pm.expect(c.id).to.eql(pm.environment.get(\"character_a_id\")); pm.expect(c.name).to.eql(\"AF QA Alpha Edited\");});"
            ]
          }
        }
      ],
      "request": {
        "method": "PUT",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_a}}",
            "type": "text"
          },
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"name\": \"AF QA Alpha Edited\",\n  \"characterClass\": \"mage\",\n  \"ancestry\": \"elf\",\n  \"background\": \"scholar\",\n  \"weapon\": \"staff\",\n  \"artifact\": \"moon-crystal\",\n  \"personality\": \"curious\",\n  \"aura\": \"arcane\",\n  \"companion\": \"owl\",\n  \"motivation\": \"knowledge\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "16 — B cria seu próprio personagem",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_b\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_b\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 201\", () => pm.response.to.have.status(201));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"B possui outro ID\", () => {const c=pm.response.json().character; pm.expect(c.name).to.eql(\"AF QA Beta\"); pm.expect(c.id).not.to.eql(pm.environment.get(\"character_a_id\")); pm.environment.set(\"character_b_id\",c.id);});"
            ]
          }
        }
      ],
      "request": {
        "method": "PUT",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_b}}",
            "type": "text"
          },
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"name\": \"AF QA Beta\",\n  \"characterClass\": \"mage\",\n  \"ancestry\": \"elf\",\n  \"background\": \"scholar\",\n  \"weapon\": \"staff\",\n  \"artifact\": \"moon-crystal\",\n  \"personality\": \"curious\",\n  \"aura\": \"arcane\",\n  \"companion\": \"owl\",\n  \"motivation\": \"knowledge\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "17 — A continua isolado de B",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_a\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 200\", () => pm.response.to.have.status(200));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"A mantém seu personagem\", () => {const c=pm.response.json().character; pm.expect(c.id).to.eql(pm.environment.get(\"character_a_id\")); pm.expect(c.name).to.eql(\"AF QA Alpha Edited\");});"
            ]
          }
        }
      ],
      "request": {
        "method": "GET",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_a}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "18 — B confirmação incorreta",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/account/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_b\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_b\"); }",
              "if (!pm.environment.get(\"password_b\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: password_b\"); }",
              "if (pm.environment.get(\"allow_local_deletes\") !== \"YES_DISPOSABLE_ONLY\") { pm.execution.skipRequest(); throw new Error(\"Exclusão local não autorizada no ambiente\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 400\", () => pm.response.to.have.status(400));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "DELETE",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_b}}",
            "type": "text"
          },
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/account/me",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"password\": \"{{password_b}}\",\n  \"confirmation\": \"CANCEL\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    },
    {
      "name": "19 — A exclui personagem",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_a\"); }",
              "if (pm.environment.get(\"allow_local_deletes\") !== \"YES_DISPOSABLE_ONLY\") { pm.execution.skipRequest(); throw new Error(\"Exclusão local não autorizada no ambiente\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 204\", () => pm.response.to.have.status(204));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Sem corpo\", () => pm.expect(pm.response.text()).to.eql(\"\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "DELETE",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_a}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "20 — A personagem ausente",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_a\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_a\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 404\", () => pm.response.to.have.status(404));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Erro JSON\", () => pm.expect(pm.response.json().error).to.be.a(\"string\"));"
            ]
          }
        }
      ],
      "request": {
        "method": "GET",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_a}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "21 — B permanece intacto",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/characters/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_b\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_b\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 200\", () => pm.response.to.have.status(200));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"B mantém seu ID\", () => pm.expect(pm.response.json().character.id).to.eql(pm.environment.get(\"character_b_id\")));"
            ]
          }
        }
      ],
      "request": {
        "method": "GET",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_b}}",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/characters/me",
        "description": "Executar apenas no laboratório local descartável."
      },
      "response": []
    },
    {
      "name": "22 — B exclui conta descartável",
      "protocolProfileBehavior": {
        "followRedirects": false,
        "disableCookies": true
      },
      "event": [
        {
          "listen": "prerequest",
          "script": {
            "type": "text/javascript",
            "exec": [
              "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
              "if (resolved !== \"http://127.0.0.1:3000/api/account/me\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
              "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }",
              "if (!pm.environment.get(\"token_b\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: token_b\"); }",
              "if (!pm.environment.get(\"password_b\")) { pm.execution.skipRequest(); throw new Error(\"Variável local ausente: password_b\"); }",
              "if (pm.environment.get(\"allow_local_deletes\") !== \"YES_DISPOSABLE_ONLY\") { pm.execution.skipRequest(); throw new Error(\"Exclusão local não autorizada no ambiente\"); }"
            ]
          }
        },
        {
          "listen": "test",
          "script": {
            "type": "text/javascript",
            "exec": [
              "pm.test(\"HTTP 204\", () => pm.response.to.have.status(204));",
              "pm.test(\"Cache-Control no-store\", () => pm.expect(pm.response.headers.get(\"Cache-Control\")).to.eql(\"no-store\"));",
              "pm.test(\"Sem corpo\", () => pm.expect(pm.response.text()).to.eql(\"\"));",
              "if(pm.response.code===204) pm.environment.unset(\"token_b\");"
            ]
          }
        }
      ],
      "request": {
        "method": "DELETE",
        "header": [
          {
            "key": "Authorization",
            "value": "Bearer {{token_b}}",
            "type": "text"
          },
          {
            "key": "Content-Type",
            "value": "application/json",
            "type": "text"
          }
        ],
        "auth": {
          "type": "noauth"
        },
        "url": "http://127.0.0.1:3000/api/account/me",
        "description": "Executar apenas no laboratório local descartável.",
        "body": {
          "mode": "raw",
          "raw": "{\n  \"password\": \"{{password_b}}\",\n  \"confirmation\": \"DELETE\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        }
      },
      "response": []
    }
  ],
  "variable": [
    {
      "key": "invalid_token",
      "value": "not-a-valid-jwt",
      "type": "string"
    }
  ]
}
COLLECTION_JSON
stage=collection_run
cat > "$work/run.cjs" <<'JS'
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const newman = require('./tools/node_modules/newman');
const base='http://127.0.0.1:54321';
const env = {};
for (const line of fs.readFileSync('status.env','utf8').split(/\r?\n/)) {
 const m=line.trim().match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
 if(m) env[m[1]]=m[2].replace(/^["']|["']$/g,'');
}
if(env.API_URL!==base || !env.ANON_KEY || !env.SERVICE_ROLE_KEY) {
 console.error('Status local nao corresponde ao contrato esperado de API_URL/ANON_KEY/SERVICE_ROLE_KEY.'); process.exit(2);
}
process.env.NODE_ENV='development'; process.env.CORS_ORIGIN='http://127.0.0.1:5173';
process.env.SUPABASE_URL=base; process.env.SUPABASE_PUBLISHABLE_KEY=env.ANON_KEY; process.env.SUPABASE_SECRET_KEY=env.SERVICE_ROLE_KEY;
const localKey=env.ANON_KEY; const adminKey=env.SERVICE_ROLE_KEY;
const collection=JSON.parse(fs.readFileSync('collection.json','utf8'));
const codes=[200,401,401,401,401,401,200,200,404,201,404,200,400,400,200,201,200,400,204,404,200,204];
const vars={local_only:'ADVENTURE_FILES_DISPOSABLE',allow_local_deletes:'YES_DISPOSABLE_ONLY',local_publishable_key:localKey,token_a:'',token_b:'',character_a_id:'',character_b_id:''};
let server;
async function main(){
 if(collection.item.length!==22 || collection.item.some(x=>!/^http:\/\/127\.0\.0\.1:(3000\/api\/|54321\/auth\/v1\/token\?grant_type=password)/.test(x.request.url) || x.protocolProfileBehavior.followRedirects!==false)) throw Error('Collection validation');
 for(const k of ['a','b']){
   vars[`email_${k}`]=`af02-${k}-${crypto.randomUUID()}@example.test`;
   vars[`password_${k}`]=crypto.randomBytes(24).toString('hex')+'Aa1!';
   const r=await fetch(base+'/auth/v1/admin/users',{method:'POST',headers:{apikey:adminKey,Authorization:`Bearer ${adminKey}`,'Content-Type':'application/json'},body:JSON.stringify({email:vars[`email_${k}`],password:vars[`password_${k}`],email_confirm:true}),redirect:'error',signal:AbortSignal.timeout(20000)});
   if(!r.ok) throw Error(`Local test-user creation HTTP ${r.status}`);
 }
 console.log('Duas contas locais ficticias criadas e confirmadas.');
 const {default:app}=await import(pathToFileURL(path.resolve('repo/api/dist/app.js')).href);
 server=app.listen(3000,'127.0.0.1'); await once(server,'listening');
 const environment={name:'AF02 disposable local',values:Object.entries(vars).map(([key,value])=>({key,value,enabled:true}))};
 const actual=new Map();
 const summary=await new Promise((resolve,reject)=>{
  newman.run({collection,environment,reporters:[],ignoreRedirects:true,timeoutRequest:20000,timeoutScript:10000,timeout:600000,disableCookieJar:true},(err,result)=>err?reject(err):resolve(result))
    .on('request',(err,args)=>{if(!err && args.response)actual.set(args.item.name,args.response.code);});
 });
 const executions=summary.run.executions||[]; let passed=0;
 collection.item.forEach((item,i)=>{
  const e=executions.find(x=>x.item.name===item.name);
  const assertions=e?.assertions||[]; const code=actual.get(item.name);
  const ok=code===codes[i] && assertions.length>0 && assertions.every(a=>!a.error&&!a.skipped) && !(e?.requestError);
  if(ok)passed++;
  console.log(`${ok?'PASS':'FAIL'} ${item.name} | HTTP ${code??'SEM RESPOSTA'} | esperado ${codes[i]} | assertions ${assertions.length}`);
 });
 const failed=summary.run.failures?.length??0;
 const stats=summary.run.stats.assertions;
 console.log(`RESULTADO AF-02 COLECAO: ${passed}/22 | respostas ${actual.size}/22 | assercoes ${stats.total} | falhas ${stats.failed} | ignoradas ${stats.pending??0} | falhas gerais ${failed}`);
 if(passed!==22 || actual.size!==22 || failed!==0 || stats.failed!==0 || (stats.pending??0)!==0) process.exitCode=1;
 console.log('Escopo: Newman local, Express real, Supabase Auth/PostgreSQL descartaveis; sem servicos hospedados.');
}
main().catch(e=>{console.error('Falha no laboratorio:',e.name, /^Local test-user creation HTTP \d+$/.test(e.message)?e.message:'consulte a etapa acima; detalhes sensiveis omitidos');process.exitCode=1;}).finally(async()=>{if(server) await new Promise(resolve=>server.close(resolve));});
JS
node --check "$work/run.cjs"
node "$work/run.cjs"
echo 'AF02 RUN CONCLUIDO; encerrando laboratorio.'
