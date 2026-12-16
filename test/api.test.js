'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const { createApp } = require('../src/app');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-lab-'));
const app = createApp({ dadosPath: path.join(dir, 'dados.json') });
const servidor = app.callback();

let bancada;

after(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('saúde e bancadas', () => {
  before(async () => {
    const r = await request(servidor).post('/bancadas')
      .send({ nome: 'Bancada Óptica', capacidade: 6, equipamentos: ['laser', 'espelhos'] })
      .expect(201);
    bancada = r.body;
  });

  test('GET /saude e header de tempo de resposta do middleware', async () => {
    const r = await request(servidor).get('/saude').expect(200);
    assert.equal(r.body.ok, true);
    assert.match(r.headers['x-tempo-resposta-ms'], /^\d+$/);
  });

  test('bancada duplicada retorna 409 e inválida 400', async () => {
    await request(servidor).post('/bancadas')
      .send({ nome: 'bancada óptica', capacidade: 2 }).expect(409);
    await request(servidor).post('/bancadas')
      .send({ nome: 'Sem capacidade', capacidade: 0 }).expect(400);
    await request(servidor).post('/bancadas').send({ capacidade: 3 }).expect(400);
  });

  test('listar bancadas inclui a criada', async () => {
    const r = await request(servidor).get('/bancadas').expect(200);
    assert.equal(r.body.length, 1);
    assert.equal(r.body[0].capacidade, 6);
  });
});

describe('reservas com conflito de horário', () => {
  const base = {
    bancadaId: null, grupo: 'Turma 1A', responsavel: 'Kaike',
    tamanhoGrupo: 4, inicio: '2026-03-10T08:00:00', fim: '2026-03-10T10:00:00',
  };

  test('criar reserva válida retorna 201', async () => {
    const r = await request(servidor).post('/reservas')
      .send({ ...base, bancadaId: bancada.id }).expect(201);
    assert.equal(r.body.status, 'ativa');
  });

  test('sobreposição na mesma bancada retorna 409; encostar no fim é livre', async () => {
    await request(servidor).post('/reservas').send({
      ...base, bancadaId: bancada.id, inicio: '2026-03-10T09:00:00', fim: '2026-03-10T11:00:00',
    }).expect(409);
    await request(servidor).post('/reservas').send({
      ...base, bancadaId: bancada.id, inicio: '2026-03-10T10:00:00', fim: '2026-03-10T11:00:00',
    }).expect(201);
  });

  test('validações: bancada inexistente 404, capacidade, intervalo e data', async () => {
    await request(servidor).post('/reservas').send({ ...base, bancadaId: 999 }).expect(404);
    await request(servidor).post('/reservas').send({ ...base, bancadaId: bancada.id, tamanhoGrupo: 7 }).expect(400);
    await request(servidor).post('/reservas').send({ ...base, bancadaId: bancada.id, fim: '2026-03-10T07:00:00' }).expect(400);
    await request(servidor).post('/reservas').send({ ...base, bancadaId: bancada.id, inicio: 'amanhã de manhã' }).expect(400);
  });
});

describe('cancelar, filtros e resumo', () => {
  test('cancelar libera o horário e cancelar de novo dá 409', async () => {
    const lista = await request(servidor).get('/reservas?status=ativa').expect(200);
    const primeira = lista.body[0];
    const cancelada = await request(servidor).post(`/reservas/${primeira.id}/cancelar`).expect(200);
    assert.equal(cancelada.body.status, 'cancelada');
    await request(servidor).post(`/reservas/${primeira.id}/cancelar`).expect(409);
    // o horário das 8h-10h volta a ficar livre
    await request(servidor).post('/reservas').send({
      bancadaId: bancada.id, grupo: 'Turma 1B', responsavel: 'Amiga', tamanhoGrupo: 2,
      inicio: '2026-03-10T08:00:00', fim: '2026-03-10T10:00:00',
    }).expect(201);
  });

  test('resumo conta bancadas, ativas e ocupação', async () => {
    const r = await request(servidor).get('/resumo').expect(200);
    assert.equal(r.body.bancadas, 1);
    assert.equal(r.body.reservasAtivas, 2);
    assert.equal(r.body.reservasCanceladas, 1);
    assert.equal(r.body.ocupacaoPorBancada['Bancada Óptica'], 2);
  });

  test('reservas de bancada inexistente retornam 404', async () => {
    await request(servidor).get('/bancadas/999/reservas').expect(404);
  });
});
