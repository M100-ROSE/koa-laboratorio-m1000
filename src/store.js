'use strict';
const fs = require('node:fs');
const path = require('node:path');

class ErroNegocio extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

/** Store em JSON: { bancadas: [], reservas: [], proximoBancadaId, proximoReservaId } */
function criarStore(caminho) {
  let dados = { bancadas: [], reservas: [], proximoBancadaId: 1, proximoReservaId: 1 };
  try {
    const lido = JSON.parse(fs.readFileSync(caminho, 'utf8'));
    if (Array.isArray(lido.bancadas) && Array.isArray(lido.reservas)) dados = { ...dados, ...lido };
  } catch { /* começa vazio */ }

  function salvar() {
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    fs.writeFileSync(caminho, JSON.stringify(dados, null, 2));
  }

  const texto = (v) => String(v ?? '').trim();

  function validarBancada(entrada) {
    const nome = texto(entrada?.nome);
    const capacidade = Number(entrada?.capacidade);
    if (!nome) throw new ErroNegocio(400, 'nome é obrigatório');
    if (!Number.isInteger(capacidade) || capacidade <= 0) {
      throw new ErroNegocio(400, 'capacidade deve ser inteiro maior que zero');
    }
    const equipamentos = Array.isArray(entrada?.equipamentos)
      ? entrada.equipamentos.map((e) => texto(e)).filter(Boolean)
      : [];
    return { nome, capacidade, equipamentos };
  }

  function acharBancada(id) {
    const b = dados.bancadas.find((x) => x.id === Number(id));
    if (!b) throw new ErroNegocio(404, 'bancada não encontrada');
    return b;
  }

  function acharReserva(id) {
    const r = dados.reservas.find((x) => x.id === Number(id));
    if (!r) throw new ErroNegocio(404, 'reserva não encontrada');
    return r;
  }

  // Intervalos [inicio, fim): dois se sobrepõem se um começa antes do fim do outro.
  function haConflito(bancadaId, inicio, fim, ignorarId = null) {
    return dados.reservas.some((r) =>
      r.bancadaId === bancadaId &&
      r.status === 'ativa' &&
      r.id !== ignorarId &&
      inicio < r.fim && r.inicio < fim);
  }

  return {
    salvar,
    listarBancadas() {
      return [...dados.bancadas].sort((a, b) => a.id - b.id);
    },
    criarBancada(entrada) {
      const campos = validarBancada(entrada);
      if (dados.bancadas.some((b) => b.nome.toLowerCase() === campos.nome.toLowerCase())) {
        throw new ErroNegocio(409, 'já existe bancada com esse nome');
      }
      const bancada = { id: dados.proximoBancadaId++, ...campos };
      dados.bancadas.push(bancada);
      salvar();
      return bancada;
    },
    obterBancada(id) { return acharBancada(id); },

    criarReserva(entrada) {
      const bancada = acharBancada(entrada?.bancadaId);
      const grupo = texto(entrada?.grupo);
      const responsavel = texto(entrada?.responsavel);
      const inicio = texto(entrada?.inicio);
      const fim = texto(entrada?.fim);
      if (!grupo) throw new ErroNegocio(400, 'grupo é obrigatório');
      if (!responsavel) throw new ErroNegocio(400, 'responsavel é obrigatório');
      const tInicio = Date.parse(inicio);
      const tFim = Date.parse(fim);
      if (Number.isNaN(tInicio) || Number.isNaN(tFim)) {
        throw new ErroNegocio(400, 'inicio e fim devem ser datas ISO válidas');
      }
      if (tFim <= tInicio) throw new ErroNegocio(400, 'fim deve ser depois do início');
      const tamanho = Number(entrada?.tamanhoGrupo);
      if (!Number.isInteger(tamanho) || tamanho <= 0) {
        throw new ErroNegocio(400, 'tamanhoGrupo deve ser inteiro maior que zero');
      }
      if (tamanho > bancada.capacidade) {
        throw new ErroNegocio(400, `grupo de ${tamanho} não cabe na bancada (capacidade ${bancada.capacidade})`);
      }
      if (haConflito(bancada.id, inicio, fim)) {
        throw new ErroNegocio(409, 'a bancada já está reservada nesse horário');
      }
      const reserva = {
        id: dados.proximoReservaId++,
        bancadaId: bancada.id,
        grupo, responsavel, tamanhoGrupo: tamanho,
        inicio, fim, status: 'ativa',
      };
      dados.reservas.push(reserva);
      salvar();
      return reserva;
    },

    listarReservas(filtros = {}) {
      let lista = [...dados.reservas];
      if (filtros.bancadaId) lista = lista.filter((r) => r.bancadaId === Number(filtros.bancadaId));
      if (filtros.status) lista = lista.filter((r) => r.status === filtros.status);
      if (filtros.busca) {
        const q = String(filtros.busca).toLowerCase();
        lista = lista.filter((r) => `${r.grupo} ${r.responsavel}`.toLowerCase().includes(q));
      }
      return lista.sort((a, b) => a.inicio.localeCompare(b.inicio));
    },

    cancelarReserva(id) {
      const r = acharReserva(id);
      if (r.status === 'cancelada') throw new ErroNegocio(409, 'reserva já cancelada');
      r.status = 'cancelada';
      salvar();
      return r;
    },

    reservasDaBancada(bancadaId) {
      acharBancada(bancadaId);
      return dados.reservas
        .filter((r) => r.bancadaId === Number(bancadaId) && r.status === 'ativa')
        .sort((a, b) => a.inicio.localeCompare(b.inicio));
    },

    resumo() {
      const ativas = dados.reservas.filter((r) => r.status === 'ativa');
      const porBancada = {};
      for (const b of dados.bancadas) {
        porBancada[b.nome] = ativas.filter((r) => r.bancadaId === b.id).length;
      }
      const agora = new Date().toISOString();
      const proximas = ativas
        .filter((r) => r.fim >= agora)
        .sort((a, b) => a.inicio.localeCompare(b.inicio))
        .slice(0, 5);
      return {
        bancadas: dados.bancadas.length,
        reservasAtivas: ativas.length,
        reservasCanceladas: dados.reservas.length - ativas.length,
        ocupacaoPorBancada: porBancada,
        proximasReservas: proximas,
      };
    },
  };
}

module.exports = { criarStore, ErroNegocio };
