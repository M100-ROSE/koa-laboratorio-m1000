'use strict';
const Koa = require('koa');
const Router = require('@koa/router');
const bodyParser = require('koa-bodyparser');
const { criarStore, ErroNegocio } = require('./store');

/**
 * App Koa testável: createApp({ dadosPath }) devolve o app sem ouvir porta.
 * A "cebola" do Koa aparece aqui: middleware de erro envolve tudo (try/catch
 * com await next()), o de tempo mede a resposta e grava um header.
 */
function createApp({ dadosPath = 'dados.json' } = {}) {
  const store = criarStore(dadosPath);
  const app = new Koa();

  // 1) erro centralizado: qualquer throw vira { erro } com o status do domínio
  app.use(async (ctx, next) => {
    try {
      await next();
    } catch (e) {
      if (e instanceof ErroNegocio) {
        ctx.status = e.status;
        ctx.body = { erro: e.message };
      } else {
        ctx.status = 500;
        ctx.body = { erro: 'erro interno' };
      }
    }
  });

  // 2) tempo de resposta em header (dá pra ver no curl -i)
  app.use(async (ctx, next) => {
    const inicio = Date.now();
    await next();
    ctx.set('x-tempo-resposta-ms', String(Date.now() - inicio));
  });

  app.use(bodyParser());

  const router = new Router();

  router.get('/saude', (ctx) => {
    ctx.body = { ok: true, servico: 'koa-laboratorio-m1000' };
  });

  router.get('/bancadas', (ctx) => {
    ctx.body = store.listarBancadas();
  });

  router.post('/bancadas', (ctx) => {
    ctx.status = 201;
    ctx.body = store.criarBancada(ctx.request.body || {});
  });

  router.get('/bancadas/:id/reservas', (ctx) => {
    ctx.body = store.reservasDaBancada(ctx.params.id);
  });

  router.post('/reservas', (ctx) => {
    ctx.status = 201;
    ctx.body = store.criarReserva(ctx.request.body || {});
  });

  router.get('/reservas', (ctx) => {
    ctx.body = store.listarReservas(ctx.query);
  });

  router.post('/reservas/:id/cancelar', (ctx) => {
    ctx.body = store.cancelarReserva(ctx.params.id);
  });

  router.get('/resumo', (ctx) => {
    ctx.body = store.resumo();
  });

  app.use(router.routes()).use(router.allowedMethods());

  return app;
}

module.exports = { createApp };
