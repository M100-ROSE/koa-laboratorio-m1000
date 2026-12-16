'use strict';
const { createApp } = require('./app');

const porta = Number(process.env.PORTA || 3000);
const app = createApp({ dadosPath: process.env.DADOS_CAMINHO || 'dados.json' });
app.listen(porta, () => console.log(`koa-laboratorio-m1000 em http://localhost:${porta}`));
