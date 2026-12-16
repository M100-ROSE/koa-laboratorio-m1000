# Koa Laboratório M-1000

API de agendamento de bancadas do laboratório de física em **Node.js + Koa 2**,
com `@koa/router`, `koa-bodyparser`, persistência em JSON e testes reais com
`node:test` + Supertest (sem abrir porta).

## O que faz

- **Bancadas** do laboratório (nome único, capacidade, equipamentos).
- **Reservas por horário** com a regra que importa: dois intervalos só
  conflitam na **mesma bancada** e apenas se se sobrepõem de verdade
  (`[início, fim)` — uma reserva começando exatamente quando a outra termina
  é aceita). Conflito = **409**.
- Validação completa: datas ISO válidas, `fim` depois do início, grupo não
  pode passar da capacidade da bancada, bancada inexistente = 404.
- **Cancelar** reserva libera o horário na hora (cancelar de novo = 409).
- `GET /resumo`: bancadas, reservas ativas/canceladas, ocupação por bancada e
  próximas reservas.
- Erros padronizados `{ "erro": "..." }` via middleware central do Koa.

## A "cebola" do Koa

Este projeto existe para mostrar o modelo de middleware do Koa, diferente do
clima de Express/Fastify dos outros back-ends:

1. **middleware de erro** envolve tudo (`try { await next() } catch`) — um
   `throw` em qualquer rota vira `{ erro }` com o status certo;
2. **middleware de tempo** mede a duração e devolve o header
   `x-tempo-resposta-ms` (dá pra ver com `curl -i`);
3. rotas em `@koa/router` com `ctx.params`, `ctx.query` e `ctx.request.body`.

## Tecnologias

- Node.js 24+ · Koa 2.16 · @koa/router 13 · koa-bodyparser 4
- Testes: `node:test` + Supertest 7 (`app.callback()`, sem abrir porta)
- Persistência em JSON (`dados.json`, env `DADOS_CAMINHO`)

## Como rodar

```bash
npm install
npm start     # http://localhost:3000  (PORTA/DADOS_CAMINHO configuráveis)
npm test      # node --test
```

```bash
curl -X POST localhost:3000/bancadas -H "Content-Type: application/json" \
  -d '{"nome":"Bancada Óptica","capacidade":6,"equipamentos":["laser","espelhos"]}'

curl -X POST localhost:3000/reservas -H "Content-Type: application/json" \
  -d '{"bancadaId":1,"grupo":"Turma 1A","responsavel":"Kaike","tamanhoGrupo":4,
       "inicio":"2026-03-10T08:00:00","fim":"2026-03-10T10:00:00"}'

curl localhost:3000/resumo
```

## Endpoints

| Método | Rota | Descrição |
|---|---|---|
| GET | `/saude` | status + header de tempo |
| GET | `/bancadas` | lista bancadas |
| POST | `/bancadas` | cria bancada (nome único) |
| GET | `/bancadas/:id/reservas` | reservas ativas da bancada |
| POST | `/reservas` | cria reserva (409 se conflita) |
| GET | `/reservas?status=&bancadaId=&busca=` | lista com filtros |
| POST | `/reservas/:id/cancelar` | cancela e libera o horário |
| GET | `/resumo` | agregados e próximas reservas |

## Estrutura

```
src/
  server.js   ponto de entrada
  app.js      middlewares (erro/tempo) + rotas Koa
  store.js    regras (conflito de horários, capacidade) e persistência JSON
test/api.test.js  integração HTTP completa
```

## Testes (saída real)

```text
▶ saúde e bancadas
  ✔ GET /saude e header de tempo de resposta do middleware
  ✔ bancada duplicada retorna 409 e inválida 400
  ✔ listar bancadas inclui a criada
▶ reservas com conflito de horário
  ✔ criar reserva válida retorna 201
  ✔ sobreposição na mesma bancada retorna 409; encostar no fim é livre
  ✔ validações: bancada inexistente 404, capacidade, intervalo e data
▶ cancelar, filtros e resumo
  ✔ cancelar libera o horário e cancelar de novo dá 409
  ✔ resumo conta bancadas, ativas e ocupação
  ✔ reservas de bancada inexistente retornam 404
ℹ tests 9 · pass 9 · fail 0
```

---
Projeto do portfólio de Kaike Guerlinguer — @M100-ROSE.
