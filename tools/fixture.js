// Dados FICTÍCIOS para o teste de regressão (nenhum dado real). Formato igual ao que o app guarda (MEM.raw, v2).
const contas = [
  { id: 'pf-cc', item: 'aaaa', pessoa: 'PF', type: 'BANK', nome: 'Banco Teste ···0001', numd: '0001', saldo: 5000, cd: {} },
  { id: 'pf-cartao', item: 'aaaa', pessoa: 'PF', type: 'CREDIT', nome: 'Cartão Teste ···9999', numd: '9999', saldo: 1200, cd: { limite: 10000, disponivel: 8800, fechamento: '2026-03-03', vencimento: '2026-03-10' } },
  { id: 'pj-cc', item: 'bbbb', pessoa: 'PJ', type: 'BANK', nome: 'Banco PJ ···0002', numd: '0002', saldo: 20000, cd: {} },
];
let n = 0;
const T = (conta, date, description, amount, extra = {}) => ({ conta, t: Object.assign({ id: 'tx' + (++n), date: date + 'T12:00:00.000Z', description, amount, type: amount >= 0 ? 'CREDIT' : 'DEBIT', category: '', status: 'POSTED' }, extra) });
const L = [];
for (const m of ['2026-01', '2026-02', '2026-03']) {
  L.push(T('pf-cc', m + '-05', 'SALARIO EMPRESA XYZ', 9000, { category: 'Salary' }));
  L.push(T('pf-cc', m + '-06', 'PIX RECEBIDO MARIA EXEMPLO', 2500));
  L.push(T('pf-cc', m + '-07', 'PIX ENVIADO FULANO DE TAL TESTE', -1500, { paymentData: { receiver: { documentNumber: '11122233344' } } }));
  L.push(T('pf-cc', m + '-08', 'PAGAMENTO CONDOMINIO EDIFICIO', -1800));
  L.push(T('pf-cc', m + '-10', 'PAGAMENTO FATURA CARTAO', -1200, { category: 'Credit card payment' }));
  L.push(T('pf-cc', m + '-11', 'APLICACAO CDB', -1000, { category: 'Investments' }));
  L.push(T('pf-cc', m + '-12', 'RENDIMENTO CDB', 45.67, { category: 'Proceeds interests and dividends' }));
  L.push(T('pf-cc', m + '-15', 'ENERGIA ELETRICA', -230.4, { category: 'Electricity' }));
  L.push(T('pf-cartao', m + '-02', 'SUPERMERCADO BOM PRECO', 640.25, { category: 'Groceries' }));
  L.push(T('pf-cartao', m + '-03', 'NETFLIX.COM', 55.9, { category: 'Video streaming' }));
  L.push(T('pf-cartao', m + '-04', 'RESTAURANTE SABOR', 180, { category: 'Eating out' }));
  L.push(T('pf-cartao', m + '-09', 'PAGAMENTO RECEBIDO', -1200, { category: 'Credit card payment' }));
  L.push(T('pf-cartao', m + '-14', 'LOJA DE ROUPAS 2/6', 150, { creditCardMetadata: { installmentNumber: 2, totalInstallments: 6, purchaseDate: '2025-12-14' } }));
  L.push(T('pj-cc', m + '-01', 'PIX RECEBIDO CLIENTE ALFA', 15000));
  L.push(T('pj-cc', m + '-05', 'DAS SIMPLES NACIONAL', -1200, { category: 'Taxes' }));
  L.push(T('pj-cc', m + '-06', 'PIX ENVIADO FULANO DE TAL TESTE', -9000, { paymentData: { receiver: { documentNumber: '11122233344' } } }));
}
L.push(T('pf-cartao', '2026-03-20', 'ESTORNO RESTAURANTE SABOR', -180));
L.push(T('pf-cc', '2026-03-28', 'PIX ENVIADO PADARIA DO BAIRRO', -32.5, { status: 'PENDING' }));
const tx = {}; for (const { conta, t } of L) (tx[conta] = tx[conta] || []).push(t);
module.exports = {
  v: 2, at: '2026-03-30T12:00:00.000Z', atCompleta: '2026-03-30T12:00:00.000Z', ids: ['aaaa', 'bbbb'],
  itens: [{ id4: 'aaaa', pessoa: 'PF', at: '2026-03-30T10:00:00.000Z' }, { id4: 'bbbb', pessoa: 'PJ', at: '2026-03-30T10:00:00.000Z' }],
  contas, proprios: { nomes: ['fulano de'], docs: ['11122233344'] }, tx,
  bills: { 'pf-cartao': [{ id: 'bj', due: '2026-01-10', total: 1200, minimo: 120 }, { id: 'b0', due: '2026-02-10', total: 1200, minimo: 120 }, { id: 'b1', due: '2026-03-10', total: 1200, minimo: 120 }, { id: 'b2', due: '2026-04-10', total: 1030, minimo: 103 }] },
  inv: [{ item: 'aaaa', chave: 'cdb|FIXED|300000', nome: 'CDB Teste', tipo: 'CDB', saldo: 3000 }], avisos: [], falhas: [],
};
