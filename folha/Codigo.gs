// Sete Rosas: encomendas, stock e opiniões numa Google Sheet.
// A loja (seterosas.pt) lê o stock e as opiniões com GET e envia encomendas com POST.
// Cada encomenda entra no separador Encomendas, desconta o stock, avisa a Rita e confirma ao cliente por email.

// Um stock por modelo e por formato: cada linha da folha Stock é "Modelo · Formato"
// O personalizado faz-se por encomenda (pedidos personalizados), por isso não tem stock
const BASES = ['Rosa de Lisieux', 'Manto de Maria', 'Carmelo', 'Arco-íris'];
// O terço tem três versões (o normal, o compacto e a edição numerada das Sete Irmãs) e a dezena duas (pulseira e porta-chaves)
const FORMATOS = ['Terço', 'Terço compacto', 'Terço Sete Irmãs', 'Dezena pulseira', 'Dezena porta-chaves'];
const MODELOS = BASES.flatMap(b => FORMATOS.map(f => `${b} · ${f}`));
const STOCK_INICIAL = 0;

// Primeira pré-venda (decidido a 01-11-2026): 20 terços (normais e compactos) e 30 dezenas (pulseiras e
// porta-chaves), à escolha do modelo, a preço especial, e 7 terços Sete Irmãs a 40 €, sem desconto: é a âncora.
// Abre já e fecha quando esgotarem os terços e as dezenas; tudo chega até 7 dias depois de fechar.
// Os vendidos contam-se pela coluna Vendidos do separador Stock, por isso uma pré-venda nova começa com os
// Vendidos a zero (ou com limites novos).
const PREVENDA = {
  grupos: { 'Terços': ['Terço', 'Terço compacto'], 'Dezenas': ['Dezena pulseira', 'Dezena porta-chaves'], 'Sete Irmãs': ['Terço Sete Irmãs'] },
  limite: { 'Terços': 20, 'Dezenas': 30, 'Sete Irmãs': 7 },
  preco: { 'Terço': 12, 'Terço compacto': 9, 'Terço Sete Irmãs': 40, 'Dezena pulseira': 7, 'Dezena porta-chaves': 7 },
  depois: { 'Terço': 20, 'Terço compacto': 17, 'Terço Sete Irmãs': 40, 'Dezena pulseira': 12, 'Dezena porta-chaves': 12 }
};
const grupoDe_ = f => Object.keys(PREVENDA.grupos).find(g => PREVENDA.grupos[g].includes(f));
// O endereço público da app (o de /a/macros/ pede sessão a quem é de fora)
const APP_URL = 'https://script.google.com/macros/s/AKfycbzDHMQaDLvuKFeFQKKcO9V5Hv6wFDiDo6OFAEM8Lc2cZCOvasNbtkcBbx-hNLXzr__Peg/exec';
const LOJA_URL = 'https://seterosas.pt';

// Colunas do separador Encomendas (1 = A)
const C = { numero: 1, data: 2, nome: 3, tel: 4, entrega: 5, morada: 6, nif: 7, nomeFiscal: 8, tercos: 9, pecas: 10,
  total: 11, nota: 12, pago: 13, enviado: 14, registo: 15, fatura: 16, email: 17, token: 18, lote: 19 };
// A coluna S, «Lote de envio», guarda a data e a hora em que a encomenda entrou num envio (Rita, 15-12-2026)

// As funções sem chave só podem correr no editor, pela dona da folha. Qualquer página servida por este
// script (a da opinião é pública) consegue chamar funções pelo google.script.run, e assim ficam fechadas.
function soNoEditor_() {
  const ativo = Session.getActiveUser().getEmail();
  if (!ativo || ativo !== Session.getEffectiveUser().getEmail()) throw new Error('Só no editor');
}

// Corre uma vez, à mão, no editor: cria os separadores com cabeçalhos, fórmulas e caixas. Apaga o que lá estiver.
function preparar() {
  soNoEditor_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetLocale('pt_PT');

  const stock = ss.getSheetByName('Stock') || ss.insertSheet('Stock');
  stock.clear();
  stock.getRange(1, 1, 1, 4).setValues([['Modelo', 'Stock da fornada', 'Vendidos', 'Restam']]).setFontWeight('bold');
  MODELOS.forEach((m, i) => {
    const r = i + 2;
    stock.getRange(r, 1, 1, 4).setValues([[m, STOCK_INICIAL, 0, `=B${r}-C${r}`]]);
  });
  stock.setFrozenRows(1);
  stock.autoResizeColumns(1, 4);

  const enc = ss.getSheetByName('Encomendas') || ss.insertSheet('Encomendas');
  enc.clear();
  const cab = ['N.º', 'Data', 'Nome', 'Telemóvel', 'Entrega', 'Morada', 'NIF', 'Nome na fatura',
    'Terços', 'Peças', 'Total (€)', 'Nota', 'Pago', 'Enviado', 'Registo CTT', 'Fatura n.º', 'Email', 'Código da opinião'];
  enc.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
  enc.setFrozenRows(1);
  enc.getRange('M2:N1000').insertCheckboxes();

  const compras = ss.getSheetByName('Compras') || ss.insertSheet('Compras');
  compras.clear();
  compras.getRange(1, 1, 1, 7).setValues([['Data', 'Loja', 'O quê', 'Quantidade', 'Valor pago (€)', 'Link', 'Fatura guardada']])
    .setFontWeight('bold');
  compras.setFrozenRows(1);
  compras.getRange('G2:G500').insertCheckboxes();

  const op = ss.getSheetByName('Opiniões') || ss.insertSheet('Opiniões');
  op.clear();
  op.getRange(1, 1, 1, 7).setValues([['Data', 'Encomenda n.º', 'Nome a mostrar', 'Rosas (1 a 5)', 'Opinião', 'Mostrar na loja', 'Email']])
    .setFontWeight('bold');
  op.setFrozenRows(1);
  op.getRange('F2:F1000').insertCheckboxes();

  const ped = ss.getSheetByName('Pedidos') || ss.insertSheet('Pedidos');
  ped.clear();
  ped.getRange(1, 1, 1, 6).setValues([['Data', 'Nome', 'Email', 'Telemóvel', 'Mensagem', 'Respondido']]).setFontWeight('bold');
  ped.setFrozenRows(1);
  ped.getRange('F2:F1000').insertCheckboxes();

  // O painel junta tudo: dinheiro, encomendas por tratar e stock
  const painel = ss.getSheetByName('Painel') || ss.insertSheet('Painel', 0);
  painel.clear();
  painel.getRange('A1').setValue('Sete Rosas').setFontSize(18).setFontWeight('bold');
  painel.getRange('A3:B12').setValues([
    ['Dinheiro', ''],
    ['Receita recebida (encomendas pagas)', '=SUMIF(Encomendas!M2:M,TRUE,Encomendas!K2:K)'],
    ['Receita por receber (encomendas por pagar)', '=SUMIFS(Encomendas!K2:K,Encomendas!M2:M,FALSE,Encomendas!A2:A,"<>")'],
    ['Custos de materiais', '=SUM(Compras!E2:E)'],
    ['Resultado (recebido menos custos)', '=B4-B6'],
    ['', ''],
    ['Encomendas', ''],
    ['Por pagar', '=COUNTIFS(Encomendas!A2:A,"<>",Encomendas!M2:M,FALSE)'],
    ['Pagas e por enviar', '=COUNTIFS(Encomendas!M2:M,TRUE,Encomendas!N2:N,FALSE)'],
    ['Enviadas', '=COUNTIF(Encomendas!N2:N,TRUE)'],
  ]);
  painel.getRange('A14').setValue('Stock desta fornada');
  painel.getRange('A15').setFormula('=Stock!A1:D' + (MODELOS.length + 1));
  painel.getRange('B4:B7').setNumberFormat('#,##0.00 "€"');
  ['A3', 'A9', 'A14'].forEach(c => painel.getRange(c).setFontWeight('bold'));
  painel.setColumnWidth(1, 320);

  const folha1 = ss.getSheetByName('Folha1') || ss.getSheetByName('Sheet1');
  if (folha1) ss.deleteSheet(folha1);
}

// Nova fornada: repõe os vendidos a zero. As encomendas antigas ficam na folha.
function novaFornada() {
  soNoEditor_();
  novaFornada_();
}

function novaFornada_() {
  const stock = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Stock');
  stock.getRange(2, 3, MODELOS.length, 1).setValue(0);
}

function lerStock_() {
  const linhas = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Stock')
    .getRange(2, 1, MODELOS.length, 4).getValues();
  const restam = {};
  linhas.forEach(([modelo, , , r]) => { restam[modelo] = Math.max(0, Number(r) || 0); });
  return restam;
}

// Quanto ainda há na pré-venda em cada grupo, somando os vendidos de todos os modelos e formatos do grupo
function prevenda_() {
  const linhas = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Stock').getRange(2, 1, MODELOS.length, 3).getValues();
  const porFormato = {}, vendidos = {}, restam = {};
  FORMATOS.forEach(f => {
    porFormato[f] = linhas.filter(r => String(r[0]).endsWith(' · ' + f)).reduce((s, r) => s + (Number(r[2]) || 0), 0);
  });
  Object.keys(PREVENDA.grupos).forEach(g => {
    vendidos[g] = PREVENDA.grupos[g].reduce((s, f) => s + porFormato[f], 0);
    restam[g] = Math.max(0, PREVENDA.limite[g] - vendidos[g]);
  });
  const fechou = PropertiesService.getScriptProperties().getProperty('PREVENDA_FECHOU') || '';
  return { grupos: PREVENDA.grupos, limite: PREVENDA.limite, preco: PREVENDA.preco, depois: PREVENDA.depois,
    porFormato, vendidos, restam, fechou };
}

// Só as opiniões marcadas para mostrar, as mais recentes primeiro
function opinioesPublicas_() {
  const op = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Opiniões');
  const n = primeiraVazia_(op, 1) - 2;
  if (n < 1) return [];
  return op.getRange(2, 1, n, 6).getValues().filter(r => r[5] === true).reverse().slice(0, 12)
    .map(r => ({ nome: String(r[2]), rosas: Number(r[3]) || 5, texto: String(r[4]),
      data: r[0] instanceof Date ? Utilities.formatDate(r[0], 'Europe/Lisbon', 'MM/yyyy') : '' }));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Sem parâmetros devolve o stock e as opiniões à loja.
// ?painel=<chave> abre a página de gestão; ?opiniao=<n.º>&t=<código> abre a página para deixar uma opinião.
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.painel) {
    if (p.painel !== chave_()) return HtmlService.createHtmlOutput('Ligação inválida.');
    const t = HtmlService.createTemplateFromFile('Painel');
    t.chave = p.painel;
    return t.evaluate().setTitle('Sete Rosas: o nosso negócio')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  if (p.opiniao) {
    const enc = encomendaPorCodigo_(Number(p.opiniao), String(p.t || ''));
    const t = HtmlService.createTemplateFromFile('Opiniao');
    t.numero = enc ? enc.numero : '';
    t.codigo = enc ? String(p.t) : '';
    t.nome = enc ? primeiroNome_(enc.nome) : '';
    t.valida = enc ? 'sim' : 'nao';
    t.loja = LOJA_URL;
    return t.evaluate().setTitle('Sete Rosas: a tua opinião')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  if (p.confirmar) {
    try { const r = tratarSessao_(String(p.confirmar)); return json_({ ok: true, pago: r.pago, numero: r.numero || null }); }
    catch (err) { return json_({ ok: false, erro: String(err.message || err) }); }
  }
  return json_({ ok: true, restam: lerStock_(), prevenda: prevenda_(), loja: lojaEstado_(p.l), opinioes: opinioesPublicas_() });
}

// A chave do painel vive nas propriedades do script; cria-se na primeira vez que é pedida
function chave_() {
  const props = PropertiesService.getScriptProperties();
  let k = props.getProperty('CHAVE_PAINEL');
  if (!k) { k = Utilities.getUuid().replace(/-/g, ''); props.setProperty('CHAVE_PAINEL', k); }
  return k;
}

function confirmar_(chave) {
  if (chave !== chave_()) throw new Error('Sem acesso');
}

// Corre no editor para saber o endereço do painel (aparece no registo de execução)
function enderecoDoPainel() {
  soNoEditor_();
  Logger.log(APP_URL + '?painel=' + chave_());
}

// O primeiro nome sempre com maiúscula, mesmo que a pessoa o tenha escrito em minúsculas (Rita, 15-12-2026)
function primeiroNome_(nome) {
  const n = String(nome || '').trim().split(/\s+/)[0] || '';
  return n.charAt(0).toLocaleUpperCase('pt-PT') + n.slice(1);
}

function eur_(n) {
  return (Number(n) || 0).toFixed(2).replace('.', ',') + ' €';
}

function encomendaPorCodigo_(numero, codigo) {
  if (!numero || !codigo) return null;
  const enc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Encomendas');
  const linha = numero + 1;
  if (linha > enc.getMaxRows()) return null;
  const r = enc.getRange(linha, 1, 1, C.token).getValues()[0];
  if (Number(r[C.numero - 1]) !== numero || String(r[C.token - 1]) !== codigo) return null;
  return { numero, nome: r[C.nome - 1], email: r[C.email - 1], linha };
}

function painelDados(chave) {
  confirmar_(chave);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const stock = ss.getSheetByName('Stock').getRange(2, 1, MODELOS.length, 4).getValues()
    .map(([modelo, total, vendidos, restam]) => ({ modelo, total: Number(total), vendidos: Number(vendidos), restam: Math.max(0, Number(restam)) }));
  // Os terços contam-se pela folha Peças, a mesma que o site usa (Rita, 13-12-2026: «estes dois têm que estar interligados»):
  // à venda é o que o site mostra; reservados são os que esperam pagamento.
  const agoraP = Date.now(), todasPecas = lerPecas_();
  stock.forEach(x => {
    const [base, fmt] = x.modelo.split(' · ');
    if (fmt !== 'Terço') return;
    const daCor = todasPecas.filter(p => p.cor === base && p.foto);
    x.restam = daCor.filter(p => livre_(p, agoraP)).length;
    x.reservados = daCor.filter(p => p.estado === 'Reservado' && !livre_(p, agoraP)).length;
    x.vendidos = daCor.filter(p => p.estado === 'Vendido').length;
  });

  const enc = ss.getSheetByName('Encomendas');
  const n = primeiraVazia_(enc, C.numero) - 2;
  const encomendas = n > 0 ? enc.getRange(2, 1, n, C.lote).getValues().map((r, i) => ({
    linha: i + 2, numero: r[0], nome: r[2], tel: String(r[3]), entrega: r[4], morada: r[5], nif: String(r[6]),
    nomeFiscal: r[7], tercos: r[8], pecas: Number(r[9]) || 0, total: Number(r[10]) || 0, nota: r[11],
    pago: r[12] === true, enviado: r[13] === true, registo: String(r[14] || ''), fatura: String(r[15] || ''),
    email: String(r[16] || ''), lote: loteTexto_(r[C.lote - 1])
  })).filter(o => !String(o.nota).startsWith('Cancelada')) : [];

  const comp = ss.getSheetByName('Compras');
  const m = primeiraVazia_(comp, 3) - 2;
  const compras = m > 0 ? comp.getRange(2, 1, m, 5).getValues().map((r, i) => ({
    linha: i + 2,
    data: r[0] instanceof Date ? Utilities.formatDate(r[0], 'Europe/Lisbon', 'dd-MM-yyyy') : String(r[0]),
    dataIso: r[0] instanceof Date ? Utilities.formatDate(r[0], 'Europe/Lisbon', 'yyyy-MM-dd') : '',
    loja: r[1], oque: r[2], valor: Number(r[4]) || 0
  })).filter(c => c.oque !== '') : [];

  const op = ss.getSheetByName('Opiniões');
  const k = primeiraVazia_(op, 1) - 2;
  const opinioes = k > 0 ? op.getRange(2, 1, k, 6).getValues().map((r, i) => ({
    linha: i + 2, numero: r[1], nome: String(r[2]), rosas: Number(r[3]) || 0, texto: String(r[4]), mostrar: r[5] === true
  })).reverse() : [];

  const ped = ss.getSheetByName('Pedidos');
  const q = ped ? primeiraVazia_(ped, 1) - 2 : 0;
  const pedidos = q > 0 ? ped.getRange(2, 1, q, 6).getValues().map((r, i) => ({
    linha: i + 2, data: r[0] instanceof Date ? Utilities.formatDate(r[0], 'Europe/Lisbon', 'dd-MM-yyyy') : String(r[0]),
    nome: String(r[1]), email: String(r[2]), tel: String(r[3]), mensagem: String(r[4]), respondido: r[5] === true
  })).reverse() : [];

  const pagas = encomendas.filter(o => o.pago);
  const entrou = pagas.reduce((s, o) => s + o.total, 0);
  const gastos = compras.reduce((s, c) => s + c.valor, 0);
  return {
    dinheiro: { entrou, gastos, sobrou: entrou - gastos, vendido: entrou,
      porReceber: encomendas.filter(o => !o.pago).reduce((s, o) => s + o.total, 0) },
    pecasVendidas: pagas.reduce((s, o) => s + o.pecas, 0),
    stock, encomendas, compras, opinioes, pedidos, feitos: feitosDados_(), prevenda: prevenda_()
  };
}

function marcarEncomenda(chave, linha, campo, valor, registo) {
  confirmar_(chave);
  const enc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Encomendas');
  if (campo === 'pago') {
    enc.getRange(linha, C.pago).setValue(valor === true);
    if (valor === true) transferenciaPaga_(linha);
  }
  if (campo === 'enviado') {
    const jaEnviada = enc.getRange(linha, C.enviado).getValue() === true;
    enc.getRange(linha, C.enviado).setValue(valor === true);
    if (registo) enc.getRange(linha, C.registo).setValue(registo);
    if (valor === true && !jaEnviada) avisarEnvio_(enc.getRange(linha, 1, 1, C.token).getValues()[0]);
  }
  if (campo === 'fatura') enc.getRange(linha, C.fatura).setValue(String(valor));
}

function novaCompra(chave, c) {
  confirmar_(chave);
  const comp = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Compras');
  comp.getRange(primeiraVazia_(comp, 3), 1, 1, 7)
    .setValues([[c.data ? new Date(c.data) : new Date(), c.loja || '', c.oque, '', Number(c.valor) || 0, '', false]]);
}

// Corrige uma compra (o quê, onde, valor, data) na linha indicada
function editarCompra(chave, linha, c) {
  confirmar_(chave);
  const comp = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Compras');
  if (linha < 2 || comp.getRange(linha, 3).getValue() === '') throw new Error('Compra não encontrada');
  comp.getRange(linha, 1, 1, 3).setValues([[c.data ? new Date(c.data) : comp.getRange(linha, 1).getValue(), c.loja || '', c.oque]]);
  comp.getRange(linha, 5).setValue(Number(c.valor) || 0);
}

// Apaga uma compra: tira a linha e acrescenta uma vazia no fim, com a caixa de verificação, para a folha não encolher
function apagarCompra(chave, linha) {
  confirmar_(chave);
  const comp = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Compras');
  if (linha < 2 || comp.getRange(linha, 3).getValue() === '') throw new Error('Compra não encontrada');
  comp.deleteRow(linha);
  comp.insertRowAfter(comp.getMaxRows());
  comp.getRange(comp.getMaxRows(), 7).insertCheckboxes();
}

function marcarPedido(chave, linha, valor) {
  confirmar_(chave);
  SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pedidos').getRange(linha, 6).setValue(valor === true);
}

function mostrarOpiniao(chave, linha, valor) {
  confirmar_(chave);
  SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Opiniões').getRange(linha, 6).setValue(valor === true);
}

// Chamada pela página da opinião. Uma opinião por encomenda; fica escondida até a Rita a mostrar.
function guardarOpiniao(numero, codigo, rosas, texto, nomeMostrar) {
  const enc = encomendaPorCodigo_(Number(numero), String(codigo));
  if (!enc) throw new Error('Ligação inválida');
  const op = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Opiniões');
  const n = primeiraVazia_(op, 1) - 2;
  if (n > 0 && op.getRange(2, 2, n, 1).getValues().some(r => Number(r[0]) === enc.numero)) throw new Error('Já existe');
  const r = Math.min(5, Math.max(1, Number(rosas) || 5));
  op.getRange(n + 2, 1, 1, 7).setValues([[new Date(), enc.numero, String(nomeMostrar || primeiroNome_(enc.nome)).slice(0, 60),
    r, String(texto || '').slice(0, 1000), false, enc.email]]);
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `Sete Rosas: nova opinião (${r} rosas)`,
    `${nomeMostrar} deixou uma opinião sobre a encomenda n.º ${enc.numero}:\n\n${texto}\n\n` +
    'Está escondida até carregares em "Mostrar na loja" no painel.');
}

function fornadaNova(chave) {
  confirmar_(chave);
  novaFornada_();
}

// Quantos terços de um modelo estão prontos para enviar: acerta o stock da fornada para que restem esses
// Passa o separador Stock para uma linha por modelo e formato, tudo a zero, sem mexer nas encomendas nem nas compras. Só no editor.
function migrarStock() {
  soNoEditor_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const stock = ss.getSheetByName('Stock');
  stock.clear();
  stock.getRange(1, 1, 1, 4).setValues([['Modelo', 'Stock da fornada', 'Vendidos', 'Restam']]).setFontWeight('bold');
  MODELOS.forEach((m, i) => { const r = i + 2; stock.getRange(r, 1, 1, 4).setValues([[m, 0, 0, `=B${r}-C${r}`]]); });
  stock.setFrozenRows(1);
  stock.autoResizeColumns(1, 4);
  ss.getSheetByName('Painel').getRange('A15').setFormula('=Stock!A1:D' + (MODELOS.length + 1));
}

function definirProntos(chave, modelo, prontos) {
  confirmar_(chave);
  const i = MODELOS.indexOf(modelo);
  if (i < 0) throw new Error('Modelo desconhecido');
  const stock = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Stock');
  const vendidos = Number(stock.getRange(i + 2, 3).getValue()) || 0;
  stock.getRange(i + 2, 2).setValue(vendidos + Math.max(0, Math.floor(Number(prontos) || 0)));
}

// Quem faz ganha por peça: 1 € por terço e 50 cêntimos por dezena. O separador Feitos guarda cada vez que
// alguém junta peças; quando se paga, as linhas ficam com a data do pagamento e o total entra nas Compras.
const PAGA_POR_PECA = { 'Terço': 1, 'Terço compacto': 1, 'Terço Sete Irmãs': 1, 'Dezena pulseira': 0.5, 'Dezena porta-chaves': 0.5 };
const FEITOS = { data: 1, quem: 2, formato: 3, modelo: 4, qtd: 5, valor: 6, pagoEm: 7, stock: 8 };

function folhaFeitos_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let f = ss.getSheetByName('Feitos');
  if (!f) {
    f = ss.insertSheet('Feitos');
    f.getRange(1, 1, 1, 8).setValues([['Data', 'Quem fez', 'Peça', 'Modelo', 'Quantas', 'A receber (€)', 'Pago em', 'Entrou no stock']])
      .setFontWeight('bold');
    f.setFrozenRows(1);
  }
  return f;
}

function feitosDados_() {
  const f = folhaFeitos_();
  const n = primeiraVazia_(f, FEITOS.quem) - 2;
  const dia = d => d instanceof Date ? Utilities.formatDate(d, 'Europe/Lisbon', 'dd-MM-yyyy') : String(d || '');
  return n > 0 ? f.getRange(2, 1, n, 8).getValues().map((r, i) => ({
    linha: i + 2, data: dia(r[0]), quem: String(r[1]), formato: String(r[2]), modelo: String(r[3]),
    qtd: Number(r[4]) || 0, valor: Number(r[5]) || 0, pagoEm: dia(r[6]), stock: r[7] === true
  })).filter(x => x.quem) : [];
}

// Regista peças feitas por alguém. Se for um modelo da loja, as peças entram também no stock.
function registarFeitos(chave, p) {
  confirmar_(chave);
  const quem = String(p.quem || '').trim().slice(0, 40);
  const qtd = Math.floor(Number(p.qtd) || 0);
  if (!quem || qtd < 1 || !(p.formato in PAGA_POR_PECA)) throw new Error('Falta quem fez, a peça ou quantas');
  const modelo = String(p.modelo || '');
  const i = MODELOS.indexOf(`${modelo} · ${p.formato}`);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    if (i >= 0) {
      const stock = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Stock');
      stock.getRange(i + 2, 2).setValue((Number(stock.getRange(i + 2, 2).getValue()) || 0) + qtd);
    }
    const f = folhaFeitos_();
    f.getRange(primeiraVazia_(f, FEITOS.quem), 1, 1, 8).setValues([[p.data ? new Date(p.data) : new Date(), quem, p.formato,
      modelo, qtd, qtd * PAGA_POR_PECA[p.formato], '', i >= 0]]);
  } finally { lock.releaseLock(); }
}

// Apaga um registo enganado, se ainda não foi pago, e tira do stock o que lá tinha posto
function apagarFeito(chave, linha) {
  confirmar_(chave);
  const f = folhaFeitos_();
  const r = f.getRange(linha, 1, 1, 8).getValues()[0];
  if (linha < 2 || !r[FEITOS.quem - 1]) throw new Error('Registo não encontrado');
  if (r[FEITOS.pagoEm - 1] !== '') throw new Error('Já foi pago');
  if (r[FEITOS.stock - 1] === true) {
    const i = MODELOS.indexOf(`${r[FEITOS.modelo - 1]} · ${r[FEITOS.formato - 1]}`);
    if (i >= 0) {
      const stock = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Stock');
      stock.getRange(i + 2, 2).setValue(Math.max(0, (Number(stock.getRange(i + 2, 2).getValue()) || 0) - (Number(r[FEITOS.qtd - 1]) || 0)));
    }
  }
  f.deleteRow(linha);
}

// Paga tudo o que falta a uma pessoa: marca as linhas com a data de hoje e junta o pagamento às Compras
function pagarA(chave, quem) {
  confirmar_(chave);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const f = folhaFeitos_();
    const porPagar = feitosDados_().filter(x => x.quem === quem && !x.pagoEm);
    if (!porPagar.length) throw new Error('Nada por pagar');
    const hoje = new Date();
    porPagar.forEach(x => f.getRange(x.linha, FEITOS.pagoEm).setValue(hoje));
    const conta = ini => porPagar.filter(x => x.formato.startsWith(ini)).reduce((s, x) => s + x.qtd, 0);
    const t = conta('Terço'), d = conta('Dezena');
    const pecas = [t ? `${t} ${t === 1 ? 'terço' : 'terços'}` : '', d ? `${d} ${d === 1 ? 'dezena' : 'dezenas'}` : ''].filter(Boolean).join(' e ');
    const total = porPagar.reduce((s, x) => s + x.valor, 0);
    novaCompra(chave, { data: Utilities.formatDate(hoje, 'Europe/Lisbon', 'yyyy-MM-dd'), loja: 'Feitos à mão', oque: `Pagamento: ${quem}, ${pecas}`, valor: total });
    return total;
  } finally { lock.releaseLock(); }
}

// Põe o stock de todos os modelos a zero (sem terços prontos). Só no editor.
function zerarStock() {
  soNoEditor_();
  const stock = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Stock');
  MODELOS.forEach((m, i) => stock.getRange(i + 2, 2).setValue(Number(stock.getRange(i + 2, 3).getValue()) || 0));
}

// Primeira linha sem nada na coluna indicada (as caixas de verificação enchem as outras colunas)
function primeiraVazia_(folha, coluna) {
  const valores = folha.getRange(2, coluna, folha.getMaxRows() - 1, 1).getValues();
  const i = valores.findIndex(r => r[0] === '');
  return i === -1 ? folha.getMaxRows() + 1 : i + 2;
}

// Os emails ao cliente: texto simples numa caixa creme, com a mesma assinatura da loja
function emailHtml_(paragrafos) {
  const corpo = paragrafos.map(p => `<p style="margin:0 0 14px">${p}</p>`).join('');
  return `<div style="background:#fdf9f3;padding:24px;font-family:Georgia,serif;color:#4b4038;font-size:16px;line-height:1.5">` +
    `<div style="max-width:520px;margin:0 auto">` +
    `<p style="margin:0 0 4px;font-size:26px;color:#9a7843">Sete Rosas</p>` +
    `<p style="margin:0 0 20px;font-style:italic;color:#9a7843">Ad Iesum per Mariam</p>${corpo}` +
    `<p style="margin:24px 0 0;font-style:italic;color:#9a7843">Um terço de cada vez, até à paz no mundo.</p>` +
    `</div></div>`;
}

function escapar_(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Vem do GitHub, que responde sempre, mesmo enquanto o domínio seterosas.pt não está ligado
const PAGELA_URL = 'https://raw.githubusercontent.com/rita906/7rosas/main/pagela-como-rezar-o-terco.pdf';

// A pagela vai em anexo; se o site não responder, vai o link
function pagela_() {
  try {
    const r = UrlFetchApp.fetch(PAGELA_URL, { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) return r.getBlob().setName('Como rezar o terço - Sete Rosas.pdf');
  } catch (err) { console.error(err); }
  return null;
}

function confirmarEncomenda_(p, numero, texto, total, especiais) {
  if (!p.email) return;
  const prazo = 'É uma encomenda da pré-venda: fazemos tudo à mão na semana a seguir ao fecho da pré-venda, ' +
    'e chega a tua casa até 7 dias depois de a pré-venda fechar. Avisamos-te quando seguir.';
  const anexo = pagela_();
  MailApp.sendEmail({
    to: p.email,
    name: 'Sete Rosas',
    attachments: anexo ? [anexo] : [],
    subject: `Sete Rosas: recebemos a tua encomenda n.º ${numero}`,
    htmlBody: emailHtml_([
      `Olá ${escapar_(primeiroNome_(p.nome))},`,
      `Recebemos a tua encomenda n.º ${numero}. Obrigada!`,
      escapar_(texto).replace(/\n/g, '<br>'),
      `<b>Total: ${eur_(total)}</b>, com portes incluídos.`,
      `Vamos enviar-te uma mensagem para o ${escapar_(p.tel)} com os dados para pagares por MB WAY. ` +
        'O teu lugar na pré-venda fica guardado; assim que o pagamento chegar, fica confirmado.',
      prazo,
      anexo ? 'Com o terço segue a pagela com os mistérios e como se reza. Em anexo vão as orações do terço em PDF, em português e em latim.'
        : `Com o terço segue a pagela com os mistérios e como se reza. As orações do terço, em português e em latim, estão <a href="${PAGELA_URL}" style="color:#9a7843">neste PDF</a>.`,
      'Se tiveres alguma dúvida, basta responderes a este email.'
    ])
  });
}

function avisarEnvio_(r) {
  const email = r[C.email - 1], codigo = r[C.token - 1], numero = r[C.numero - 1];
  if (!email) return;
  const link = `${APP_URL}?opiniao=${numero}&t=${codigo}`;
  const registo = r[C.registo - 1];
  MailApp.sendEmail({
    to: email,
    name: 'Sete Rosas',
    subject: `Sete Rosas: a tua encomenda n.º ${numero} já seguiu`,
    htmlBody: emailHtml_([
      `Olá ${escapar_(primeiroNome_(r[C.nome - 1]))},`,
      `A tua encomenda n.º ${numero} já seguiu pelos CTT, em correio registado, com a pagela dos mistérios e de como se reza.`,
      registo ? `O código do registo é <b>${escapar_(registo)}</b>. Podes acompanhar o envio no <a href="https://appserver2.ctt.pt/feapl_2/app/open/objectSearch/objectSearch.jspx?objects=${encodeURIComponent(registo)}" style="color:#9a7843">site dos CTT</a>.` : '',
      'Quando chegar, diz-nos, por favor: basta responderes a este email.',
      'E se gostares, partilha uma fotografia no Instagram e identifica-nos em <b>@seterosas</b> e <b>@ritacastro.pt</b>. Assim mais famílias descobrem o terço.',
      `<a href="${link}" style="display:inline-block;background:#9a7843;color:#fffdf9;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;padding:12px 22px;border-radius:999px">Deixar a minha opinião</a>`
    ].filter(Boolean))
  });
}

// Pedido personalizado (quantidades, casamentos, cores à medida): guarda, avisa a Rita e confirma ao cliente
function pedidoPersonalizado_(p) {
  if (!p.nome || !p.email || !p.mensagem) return json_({ ok: false, erro: 'dados' });
  // Travão (19-12-2026): um pedido por email de 10 em 10 minutos, e os emails das encomendas têm prioridade na quota
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(p.email))) return json_({ ok: false, erro: 'dados' });
  const cache = CacheService.getScriptCache(), ck = 'pedido:' + String(p.email).trim().toLowerCase().slice(0, 120);
  if (cache.get(ck)) return json_({ ok: true });
  if (MailApp.getRemainingDailyQuota() < 20) return json_({ ok: false, erro: 'cheio' });
  cache.put(ck, '1', 600);
  const ped = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pedidos');
  const linha = primeiraVazia_(ped, 1);
  ped.getRange(linha, 1, 1, 6).setValues([[new Date(), p.nome, p.email, p.tel ? "'" + p.tel : '',
    String(p.mensagem).slice(0, 3000), false]]);
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(), replyTo: p.email,
    subject: `Sete Rosas: pedido personalizado de ${p.nome}`,
    body: `${p.nome} · ${p.email}${p.tel ? ' · ' + p.tel : ''}\n\n${p.mensagem}\n\n${p.consentimento === true ? 'Autorizou o tratamento dos dados (RGPD) no formulário.\n\n' : ''}Para responder, basta responder a este email.`
  });
  try {
    MailApp.sendEmail({
      to: p.email, name: 'Sete Rosas',
      subject: 'Sete Rosas: recebemos o teu pedido',
      htmlBody: emailHtml_([
        `Olá ${escapar_(primeiroNome_(p.nome))},`,
        'Recebemos o teu pedido personalizado. Obrigada por pensares em nós!',
        'Vamos ver com calma e respondemos-te por email a dizer se é possível e quais são os prazos.'
      ])
    });
  } catch (err) { console.error(err); }
  return json_({ ok: true });
}

// Corpo esperado: {nome, email, tel, entrega, morada, nif, nomeFiscal, obs, itens:[{modelo, formato, det, q, preco}]}
// ou {tipo: 'pedido', nome, email, tel, mensagem} para um pedido personalizado
function doPost(e) {
  const corpo = JSON.parse(e.postData.contents);
  if (corpo.tipo === 'painel') return painelPedido_(corpo);
  if (corpo.tipo === 'pedido') return pedidoPersonalizado_(corpo);
  if (corpo.tipo === 'checkout') return checkout_(corpo);
  if (corpo.tipo === 'espera') return espera_(corpo);
  if (corpo.tipo === 'pdf') return pedirPdf_(corpo);
  if (corpo.tipo === 'lista') return json_(entrarNaEspera_(corpo.id, corpo.t, corpo));
  // A entrada antiga da pré-venda (um pedido sem tipo) fechou a 19-12-2026: o site já não a usava, e qualquer pessoa
  // podia por ali criar encomendas falsas e fazer sair emails da conta da Rita. O código dela está no git, se voltar.
  return json_({ ok: false, erro: 'tipo' });
}

// ───────────────────────── A loja nova (decidido pela Rita a 28-11-2026) ─────────────────────────
// Só terços, nas quatro cores, a 20 € com portes. Cada terço é uma peça única, com a sua fotografia, e quem compra
// escolhe aquele que vê. Paga-se logo, só por MB WAY, na página da Stripe, sem se ver o número de ninguém.
// Ao carregar em Comprar, a peça fica reservada durante os 30 minutos da página de pagamento; se não pagar, volta à loja.
// Quando a pré-venda está fechada, ou a cor esgotou, fica-se na lista de espera dessa cor.
// A chave da Stripe vive nas propriedades do script (STRIPE_SK), e põe-se pelo painel, nunca no código.
const PRECO_TERCO = 25;
// A fornada de 19-12-2026 (Rita e Bernardo): 25 € com o guia «Vamos Conhecer Jesus» oferecido (vale 7,99 €), no máximo
// 2 terços por compra, e só para quem está na lista de espera. Cada pessoa da lista recebe no email das 21h um link só
// seu (?l=<assinatura do email>); sem ele, o site mostra a fornada fechada, com quantos restam, e a lista para a próxima.
// Para abrir a loja a toda a gente, SO_LISTA passa a false. O guia segue anexado ao email de confirmação do pagamento.
const MAX_POR_COMPRA = 2;
// O último dia a 20 € (Rita, 19-12-2026, às 20h30): quem está na lista inscreveu-se a contar com 20 €, por isso, até ao fim
// de 19-12-2026, escolhe entre o terço a 20 € sem o guia ou a 25 € com o guia. Depois disso fica só a opção de 25 € com o
// guia. A escolha fica escrita na encomenda, para se ver o que as pessoas preferem.
const PRECO_SEM_GUIA = 20;
const SEM_GUIA_ATE = '2026-12-19 23:59';
const semGuiaAinda_ = () => Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd HH:mm') <= SEM_GUIA_ATE;
const GUIA_TXT = 'Com o guia «Vamos Conhecer Jesus» (oferta)', SEM_GUIA_TXT = 'Sem o guia (20 €, o último dia a este preço)';
const SO_LISTA = true;
const GUIA_OFERTA_ID = '1ZNLucucQjQjToDgxjADEn6-Wvod_SHMu';   // o PDF do guia na Drive da Rita (guia-ebook.pdf)
const acessoLista_ = email => assinatura_('fornada:' + String(email).trim().toLowerCase());
// Quem tem o link: devolve o email da lista de espera a que a assinatura pertence, ou '' se não for de ninguém da lista
function membroLista_(t) {
  t = String(t || '').trim();
  if (!/^[0-9a-f]{24}$/.test(t)) return '';
  // A Rita tem sempre o seu link, para experimentar a loja como a lista a vê, esteja ou não inscrita
  const dona = PAINEL_EMAILS.find(em => acessoLista_(em) === t);
  if (dona) return dona;
  const f = folhaEspera_();
  const n = primeiraVazia_(f, ESPERA.cor) - 2;
  if (n < 1) return '';
  const emails = [...new Set(f.getRange(2, ESPERA.email, n, 1).getValues().map(r => String(r[0]).trim().toLowerCase()).filter(Boolean))];
  return emails.find(em => acessoLista_(em) === t) || '';
}
function guiaOferta_() {
  try { return DriveApp.getFileById(GUIA_OFERTA_ID).getBlob().setName('Vamos Conhecer Jesus - Sete Rosas.pdf'); }
  catch (e) { console.error('Guia: ' + e); return null; }
}
const RESERVA_MIN = 30;
// Paga-se por MB WAY (na Stripe da Azimute, que o TOP Club ignora pela marca sete_rosas desde 13-12-2026) ou por transferência
// bancária, à escolha de quem compra (Rita, 13-12-2026). Na transferência o terço fica reservado 30 minutos para transferir e mandar
// o comprovativo (eram 24 horas até 16-12-2026, Rita), e a Rita confirma no painel, no botão «O dinheiro chegou». Para tirar um dos dois, tira-se daqui.
const METODOS = ['mbway', 'transferencia'];
const METODO = METODOS.length === 1 ? METODOS[0] : 'ambos';
const RESERVA_TRF_MIN = 30;   // 30 minutos desde 19-12-2026 (Rita); depois o terço volta à loja sozinho
const IBAN = 'PT50 0045 5081 4037 1101 1368 5';
const TITULAR = 'Azimute Total, Lda.';
const trf_ = n => 'TRF-' + n;
// O que se comprou, por cor e sem os números das peças (Rita, 13-12-2026): dois iguais são «2 × Terço Arco da Aliança»
// As variantes de cada cor (Rita, 19-12-2026): cada fotografia é um terço diferente, e o nome diz qual é (Manto de Maria 1 ou 2).
// A chave é o id da fotografia na Drive, o mesmo da coluna «Fotografia» da folha Peças. Sem variante, fica o nome da cor.
const VARIANTES = {
  '1wVpNEKMF2IGZZOyC6fnme37j-zAgcJEn': 'Carmelo 1', '17hC78rM15p1UF7aQ3HdW3eEKPWPXTHiU': 'Carmelo 2',
  '130wBPTsfv5L5PdIN0HnhI4oGZnqrmW8C': 'Rosa de Lisieux 1', '1f2ei_DsaEhZaCCMPl6_ueslOmEH51vpB': 'Rosa de Lisieux 2',
  '1s09aCrPmJ5KiUs2qvx8vxEFAWpK8hRa1': 'Manto de Maria 1', '1acX5kHedIfbjLmC_O1duhO4rw1wWZKb4': 'Manto de Maria 2'
};
const nomePeca_ = p => VARIANTES[p.foto] || nomeCor_(p.cor);
function textoPorCor_(pecas) {
  const n = {};
  pecas.forEach(x => { const k = nomePeca_(x); n[k] = (n[k] || 0) + 1; });
  return Object.keys(n).map(c => `${n[c]} × Terço ${c}`).join('\n');
}
const PECAS = { id: 1, data: 2, cor: 3, quem: 4, foto: 5, estado: 6, ate: 7, sessao: 8, encomenda: 9 };
const ESPERA = { data: 1, cor: 2, nome: 3, email: 4, avisado: 5, consentimento: 6, quantidade: 7 };
const MAX_ESPERA = 10;   // até 10 terços de cada cor por pessoa, na lista de espera
const SEM_COR = 'Qualquer cor';
// O nome que o cliente lê: o terço das cores do arco-íris chama-se Arco da Aliança (Génesis 9,13), desde 13-12-2026.
// Na folha, no stock e no painel a cor continua a ser «Arco-íris», para não partir os dados que já existem.
const nomeCor_ = c => String(c) === 'Arco-íris' ? 'Arco da Aliança' : String(c);

function folha_(nome, cab) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let f = ss.getSheetByName(nome);
  if (!f) {
    f = ss.insertSheet(nome);
    f.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
    f.setFrozenRows(1);
  }
  return f;
}
const folhaPecas_ = () => folha_('Peças', ['N.º', 'Data', 'Cor', 'Quem fez', 'Fotografia', 'Estado', 'Reservado até', 'Sessão Stripe', 'Encomenda']);
// As colunas do consentimento (RGPD) e da quantidade juntaram-se a 13-12-2026: numa folha que já existia, escreve-se o
// cabeçalho que falta. Uma linha por cor; uma linha antiga, sem quantidade, conta como 1 terço.
const folhaEspera_ = () => {
  const f = folha_('Lista de espera', ['Data', 'Cor', 'Nome', 'Email', 'Avisado em', 'Consentimento', 'Quantidade']);
  if (!f.getRange(1, ESPERA.consentimento).getValue()) f.getRange(1, ESPERA.consentimento).setValue('Consentimento').setFontWeight('bold');
  if (!f.getRange(1, ESPERA.quantidade).getValue()) f.getRange(1, ESPERA.quantidade).setValue('Quantidade').setFontWeight('bold');
  return f;
};
const qtdEspera_ = v => Math.max(1, Math.floor(Number(v)) || 1);
// Os pedidos que vêm do site: [{cor, q}], cada cor uma vez, de 1 a 10; uma página antiga manda só {cor}, que vale 1
function pedidosEspera_(corpo, semCorVale) {
  const lista = Array.isArray(corpo.pedidos) ? corpo.pedidos : (corpo.cor ? [{ cor: corpo.cor, q: 1 }] : []);
  const porCor = {};
  lista.forEach(x => {
    const cor = String(x && x.cor || ''), q = Math.floor(Number(x && x.q));
    if (!(BASES.includes(cor) || (semCorVale && cor === SEM_COR)) || !(q >= 1)) return;
    porCor[cor] = Math.min(MAX_ESPERA, q);
  });
  return Object.keys(porCor).map(cor => ({ cor, q: porCor[cor] }));
}
// Escreve os pedidos de um email: a cor em que já está à espera (e ainda não foi avisado) fica com a quantidade nova
function gravarEspera_(email, nome, pedidos, consentimento) {
  const f = folhaEspera_();
  const n = primeiraVazia_(f, ESPERA.cor) - 2;
  const linhas = n > 0 ? f.getRange(2, 1, n, 5).getValues() : [];
  let fim = n + 2;
  pedidos.forEach(x => {
    const i = linhas.findIndex(r => String(r[3]).trim().toLowerCase() === email && String(r[1]) === x.cor && !r[4]);
    if (i >= 0) { f.getRange(i + 2, ESPERA.quantidade).setValue(x.q); if (nome && !linhas[i][2]) f.getRange(i + 2, ESPERA.nome).setValue(nome); return; }
    f.getRange(fim++, 1, 1, 7).setValues([[new Date(), x.cor, nome, email, '', consentimento ? new Date() : '', x.q]]);
  });
}

function fotoUrl_(id) { return id ? `https://lh3.googleusercontent.com/d/${id}=w900` : ''; }

function lerPecas_() {
  const f = folhaPecas_();
  const n = primeiraVazia_(f, PECAS.id) - 2;
  if (n < 1) return [];
  return f.getRange(2, 1, n, 9).getValues().map((r, i) => ({
    linha: i + 2, id: Number(r[0]), cor: String(r[2]), quem: String(r[3]), foto: String(r[4]), estado: String(r[5]),
    ate: r[6] instanceof Date ? r[6].getTime() : 0, sessao: String(r[7]), encomenda: String(r[8])
  }));
}
// Uma peça está livre se está disponível, ou se a reserva já passou do prazo sem pagamento a decorrer
const livre_ = (p, agora) => p.estado === 'Disponível' || (p.estado === 'Reservado' && p.ate && p.ate < agora);

function lojaEstado_(acesso) {
  const props = PropertiesService.getScriptProperties();
  const agora = Date.now();
  const pecas = lerPecas_();
  const livres = pecas.filter(p => livre_(p, agora) && p.foto);
  const restam = {};
  BASES.forEach(b => { restam[b] = livres.filter(p => p.cor === b).length; });
  const ciclo = pecas.filter(p => p.foto && (livre_(p, agora) || p.estado === 'Reservado' ||
    (p.estado === 'Vendido' && p.encomenda && String(props.getProperty('LOJA_ABERTA_EM') || '') <= String(p.encomenda.split('|')[1] || ''))));
  return {
    aberta: props.getProperty('LOJA_ABERTA') === 'sim',
    proxima: props.getProperty('LOJA_PROXIMA') || '',
    // A hora a que a fornada agendada abre (FORNADA_AS), para o contador do site; 0 quando não há nenhuma por abrir
    abreEm: FORNADA_AS && props.getProperty('FORNADA_FEITA') !== FORNADA_AS && props.getProperty('LOJA_ABERTA') !== 'sim'
      ? Utilities.parseDate(FORNADA_AS, 'Europe/Lisbon', 'yyyy-MM-dd HH:mm').getTime() : 0,
    pagamento: METODOS.includes('transferencia') || !!props.getProperty('STRIPE_SK'),
    metodo: METODO,
    metodos: METODOS.filter(m => m !== 'mbway' || !!props.getProperty('STRIPE_SK')),
    preco: PRECO_TERCO,
    precoSemGuia: semGuiaAinda_() ? PRECO_SEM_GUIA : 0,
    maximo: MAX_POR_COMPRA,
    soLista: SO_LISTA,
    acesso: SO_LISTA ? !!membroLista_(acesso) : true,
    restam,
    limite: Math.max(livres.length, ciclo.length),
    pecas: livres.map(p => ({ id: p.id, cor: p.cor, nome: VARIANTES[p.foto] || '', foto: fotoUrl_(p.foto) }))
  };
}

// A Stripe por UrlFetch: corpo em formulário, com a chave secreta
function stripe_(metodo, caminho, dados) {
  const sk = PropertiesService.getScriptProperties().getProperty('STRIPE_SK');
  if (!sk) throw new Error('Falta a chave da Stripe');
  const pares = [];
  const juntar = (pref, v) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((x, i) => juntar(`${pref}[${i}]`, x));
    else if (typeof v === 'object') Object.keys(v).forEach(k => juntar(pref ? `${pref}[${k}]` : k, v[k]));
    else pares.push(encodeURIComponent(pref) + '=' + encodeURIComponent(v));
  };
  juntar('', dados || {});
  const op = { method: metodo, headers: { Authorization: 'Bearer ' + sk }, muteHttpExceptions: true };
  if (metodo === 'post') { op.payload = pares.join('&'); op.contentType = 'application/x-www-form-urlencoded'; }
  const r = UrlFetchApp.fetch('https://api.stripe.com/v1/' + caminho + (metodo === 'get' && pares.length ? '?' + pares.join('&') : ''), op);
  const j = JSON.parse(r.getContentText());
  if (r.getResponseCode() >= 300) throw new Error('Stripe: ' + (j.error && j.error.message || r.getResponseCode()));
  return j;
}

// Comprar: reserva as peças escolhidas e abre a página de pagamento da Stripe, só com MB WAY
function checkout_(corpo) {
  const ids = (corpo.pecas || []).map(Number).filter(Boolean);
  const volta = /^https:\/\/(www\.)?seterosas\.pt\/?$|^http:\/\/localhost:\d+\/?$/.test(String(corpo.volta || '')) ? String(corpo.volta) : LOJA_URL + '/';
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('LOJA_ABERTA') !== 'sim') return json_({ ok: false, erro: 'fechada', loja: lojaEstado_(corpo.acesso) });
  if (SO_LISTA && !membroLista_(corpo.acesso)) return json_({ ok: false, erro: 'lista', loja: lojaEstado_(corpo.acesso) });
  if (!ids.length) return json_({ ok: false, erro: 'dados' });
  if (ids.length > MAX_POR_COMPRA) return json_({ ok: false, erro: 'maximo' });
  // Os dados de envio pedem-se no site antes do pagamento (13-12-2026), para o código postal ser obrigatório e ter o formato 0000-000.
  // Sem eles (uma página antiga ainda aberta), é a Stripe que pede a morada, como antes.
  let cli = null;
  if (corpo.cliente) {
    const c = corpo.cliente, t = (x, n) => String(x || '').trim().slice(0, n);
    cli = { nome: t(c.nome, 80), email: t(c.email, 120).toLowerCase(), tel: t(c.tel, 20), morada: t(c.morada, 160), cp: t(c.cp, 8), localidade: t(c.localidade, 60) };
    if (!cli.nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cli.email) || cli.tel.replace(/\D/g, '').length < 9 || cli.morada.length < 5 ||
      !/^\d{4}-\d{3}$/.test(cli.cp) || !cli.localidade || c.consentimento !== true) return json_({ ok: false, erro: 'dados' });
    // Fatura com contribuinte (13-12-2026): só para quem a pede na compra. Fica na encomenda, e a Rita fatura à mão.
    cli.nif = String(c.nif || '').replace(/\D/g, '');
    cli.nomeFiscal = t(c.nomeFiscal, 80);
    if (cli.nif && !/^\d{9}$/.test(cli.nif)) return json_({ ok: false, erro: 'dados' });
  }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const agora = Date.now();
    const pecas = lerPecas_();
    const escolhidas = ids.map(id => pecas.find(p => p.id === id));
    if (escolhidas.some(p => !p || !p.foto || !livre_(p, agora))) return json_({ ok: false, erro: 'esgotou', loja: lojaEstado_(corpo.acesso) });
    // Sem escolha (uma página antiga, que só falava de transferência), vai por transferência
    const escolha = METODOS.includes(corpo.metodo) ? corpo.metodo : METODOS.includes('transferencia') ? 'transferencia' : 'mbway';
    const guia = !(corpo.oferta === 'simples' && semGuiaAinda_());
    const preco = guia ? PRECO_TERCO : PRECO_SEM_GUIA;
    if (escolha === 'transferencia') {
      if (!cli) return json_({ ok: false, erro: 'dados' });
      return json_(reservarTransferencia_(escolhidas, cli, agora, guia));
    }
    const expira = Math.floor(agora / 1000) + RESERVA_MIN * 60 + 30;
    const s = stripe_('post', 'checkout/sessions', Object.assign(cli ? { customer_email: cli.email } : {
      shipping_address_collection: { allowed_countries: ['PT'] },
      phone_number_collection: { enabled: true }
    }, {
      mode: 'payment', locale: 'pt',
      payment_method_types: ['mb_way'],
      line_items: escolhidas.map(p => ({ quantity: 1, price_data: { currency: 'eur', unit_amount: preco * 100,
        product_data: { name: `Terço ${nomePeca_(p)}, n.º ${p.id}${guia ? ', com o guia' : ''}`, description: 'Feito à mão pelas Sete Rosas, com a pagela de como rezar o terço. Portes incluídos.' + (guia ? ' Com o guia «Vamos Conhecer Jesus» em PDF, por email, como oferta.' : '') + ' As cruzes e as contas podem variar ligeiramente da fotografia e estão sujeitas ao stock existente.', images: [fotoUrl_(p.foto)] } } })),
      custom_text: { submit: { message: 'Depois de pagares, aprova o pagamento na app MB WAY. O teu terço fica guardado durante 30 minutos.' } },
      expires_at: expira,
      success_url: volta + '?pago={CHECKOUT_SESSION_ID}',
      cancel_url: volta + '?cancelado=1#comprar',
      // A marca sete_rosas (13-12-2026): a conta Stripe é a da Azimute, e as funções do TOP Club e do TOP Biz que ouvem
      // essa conta ignoram os pagamentos com esta marca. Sem ela, a compra de um terço abria um acesso pago ao TOP Club.
      payment_intent_data: { metadata: { sete_rosas: '1', pecas: escolhidas.map(p => p.id).join(',') } },
      metadata: Object.assign({ sete_rosas: '1', pecas: escolhidas.map(p => p.id).join(','), guia: guia ? '1' : '0' },
        cli ? Object.assign({ nome: cli.nome, tel: cli.tel, morada: cli.morada, cp: cli.cp, localidade: cli.localidade, consentimento: new Date().toISOString() },
          cli.nif ? { nif: cli.nif } : {}, cli.nif && cli.nomeFiscal ? { nome_fiscal: cli.nomeFiscal } : {}) : {})
    }));
    const f = folhaPecas_();
    escolhidas.forEach(p => {
      f.getRange(p.linha, PECAS.estado, 1, 3).setValues([['Reservado', new Date(expira * 1000), s.id]]);
    });
    return json_({ ok: true, url: s.url });
  } finally { lock.releaseLock(); }
}

// A encomenda por transferência nasce já na folha, por pagar, com as peças reservadas 30 minutos
function reservarTransferencia_(escolhidas, cli, agora, guia) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const enc = ss.getSheetByName('Encomendas');
  const numero = primeiraVazia_(enc, C.numero) - 1;
  const ate = new Date(agora + RESERVA_TRF_MIN * 60000);
  const ateTxt = Utilities.formatDate(ate, 'Europe/Lisbon', "dd-MM 'às' HH:mm");
  const total = escolhidas.length * (guia === false ? PRECO_SEM_GUIA : PRECO_TERCO);
  const texto = textoPorCor_(escolhidas) + '\n' + (guia === false ? SEM_GUIA_TXT : GUIA_TXT);
  const morada = `${cli.morada}, ${cli.cp} ${cli.localidade}`;
  const codigo = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  enc.getRange(numero + 1, 1, 1, C.token).setValues([[numero, new Date(), cli.nome, "'" + cli.tel, 'CTT', morada, cli.nif ? "'" + cli.nif : '', cli.nif ? cli.nomeFiscal || '' : '', texto,
    escolhidas.length, total, `Transferência: à espera até ${ateTxt}`, false, false, '', '', cli.email, codigo]]);
  const f = folhaPecas_();
  escolhidas.forEach(p => f.getRange(p.linha, PECAS.estado, 1, 3).setValues([['Reservado', ate, trf_(numero)]]));
  const ref = `Sete Rosas ${numero}`;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `Sete Rosas: encomenda n.º ${numero} por transferência (${eur_(total)})`,
    `${cli.nome} · ${cli.tel} · ${cli.email}\n\n${texto}\n\nTotal: ${eur_(total)}, por transferência, até ${ateTxt}.\nMorada: ${morada}${cli.nif ? '\nQuer fatura com contribuinte: ' + cli.nif + (cli.nomeFiscal ? ', ' + cli.nomeFiscal : '') : ''}\n\n` +
    `O comprovativo chega como resposta a este email do cliente, com o n.º ${numero} no assunto. Quando o dinheiro chegar, carrega em «O dinheiro chegou» na encomenda n.º ${numero}, no painel.\n\nFolha: ${ss.getUrl()}`);
  try {
    MailApp.sendEmail({ to: cli.email, name: 'Sete Rosas', subject: `Sete Rosas: a tua encomenda n.º ${numero}`,
      htmlBody: emailHtml_([
        `Olá ${escapar_(primeiroNome_(cli.nome))},`,
        `Obrigada pela tua compra! O número da tua encomenda é o <b>${numero}</b>.`,
        `${escolhidas.length > 1 ? 'Os teus terços ficam reservados' : 'O teu terço fica reservado'} durante 30 minutos. Tens até <b>${ateTxt}</b> para transferir <b>${eur_(total)}</b> e nos enviares o comprovativo:`,
        `IBAN: <b>${IBAN}</b><br>Titular: ${TITULAR}<br>Descritivo: <b>${ref}</b>`,
        escapar_(texto).replace(/\n/g, '<br>'),
        `Para enviares o comprovativo, <b>responde a este email</b>. O assunto já leva o número da encomenda (n.º ${numero}), e é por ele que sabemos que a transferência é tua, mesmo que a conta esteja noutro nome. Assim que o dinheiro chegar, mandamos-te a confirmação e o terço segue por CTT, em até 5 dias úteis.`,
        `Se o comprovativo não chegar até ${ateTxt}, a encomenda é cancelada e o terço volta à loja.`
      ]) });
  } catch (err) { console.error(err); }
  return { ok: true, transferencia: { numero, total, pecas: escolhidas.length, iban: IBAN, titular: TITULAR, ref, ate: ateTxt } };
}

// «O dinheiro chegou» numa encomenda por transferência: as peças passam a vendidas e quem comprou recebe a confirmação
function transferenciaPaga_(linha) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const enc = ss.getSheetByName('Encomendas');
  const r = enc.getRange(linha, 1, 1, C.token).getValues()[0];
  if (!String(r[C.nota - 1]).startsWith('Transferência')) return;
  const numero = r[0];
  const f = folhaPecas_();
  const minhas = lerPecas_().filter(p => p.sessao === trf_(numero) && p.estado !== 'Vendido');
  const hoje = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd HH:mm');
  minhas.forEach(x => f.getRange(x.linha, PECAS.estado, 1, 4).setValues([['Vendido', '', trf_(numero), numero + '|' + hoje]]));
  const stock = ss.getSheetByName('Stock');
  minhas.forEach(x => {
    const i = MODELOS.indexOf(`${x.cor} · Terço`);
    if (i >= 0) { const cel = stock.getRange(i + 2, 3); cel.setValue((Number(cel.getValue()) || 0) + 1); }
  });
  enc.getRange(linha, C.nota).setValue('Pago por transferência');
  try { confirmarPaga_({ nome: r[2], email: String(r[C.email - 1] || '') }, numero, r[8], Number(r[10]) || 0, !String(r[8]).includes(SEM_GUIA_TXT)); } catch (err) { console.error(err); }
}

// O comprovativo chega como resposta ao email da encomenda, com o n.º no assunto (Rita, 13-12-2026). A vigia procura-o no
// Gmail da Rita: um email com anexo, que não seja dela, com «encomenda» e o n.º no assunto ou vindo do email de quem comprou.
// Se o encontrar, a reserva já não cai ao fim da hora: fica à espera de a Rita ver o banco e carregar em «O dinheiro chegou».
const ESPERA_COMPROVATIVO_DIAS = 7;
function procurarComprovativos_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const enc = ss.getSheetByName('Encomendas');
  const n = primeiraVazia_(enc, C.numero) - 2;
  if (n < 1) return;
  const f = folhaPecas_();
  const pecas = lerPecas_();
  enc.getRange(2, 1, n, C.token).getValues().forEach((r, i) => {
    if (r[C.pago - 1] === true || !String(r[C.nota - 1]).startsWith('Transferência: à espera')) return;
    const numero = r[0], email = String(r[C.email - 1] || '').trim();
    const q = `(subject:(encomenda ${numero})${email ? ' OR from:' + email : ''}) has:attachment -from:me newer_than:3d`;
    const fios = GmailApp.search(q, 0, 1);
    if (!fios.length) return;
    const quando = Utilities.formatDate(new Date(), 'Europe/Lisbon', "dd-MM 'às' HH:mm");
    enc.getRange(i + 2, C.nota).setValue(`Transferência: comprovativo recebido a ${quando}, confirmar no banco`);
    const ate = new Date(Date.now() + ESPERA_COMPROVATIVO_DIAS * 86400000);
    pecas.filter(p => p.sessao === trf_(numero) && p.estado === 'Reservado').forEach(p => f.getRange(p.linha, PECAS.ate).setValue(ate));
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `Sete Rosas: chegou o comprovativo da encomenda n.º ${numero}`,
      `${r[2]} mandou o comprovativo da transferência de ${eur_(Number(r[10]) || 0)}.\n\n` +
      `Vê no banco se o dinheiro entrou e carrega em «O dinheiro chegou» na encomenda n.º ${numero}, no painel. ` +
      `Até lá o terço continua guardado, já sem o prazo de 30 minutos.\n\nO email: ${fios[0].getPermalink()}`);
  });
}

// Passaram os 30 minutos sem comprovativo: desde 19-12-2026 (Rita) a encomenda cancela-se sozinha, o terço volta à loja,
// quem comprou recebe o email do cancelamento e a Rita um aviso. Até aí (13-12-2026) só se cancelava com o check dela.
// Quem mandou o comprovativo a tempo não cai aqui: procurarComprovativos_ corre antes e alarga a reserva.
function transferenciaPrazo_(numero) {
  const enc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Encomendas');
  const r = enc.getRange(numero + 1, 1, 1, C.token).getValues()[0];
  if (r[0] === numero && r[C.pago - 1] !== true && String(r[C.nota - 1]).startsWith('Transferência: à espera')) {
    transferenciaCaducou_(numero, 'Cancelada sozinha: passaram 30 minutos sem a transferência');
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `Sete Rosas: a encomenda n.º ${numero} foi cancelada (30 minutos sem transferência)`,
      `${r[2]} (${r[C.email - 1]}) não mandou o comprovativo da transferência de ${eur_(Number(r[10]) || 0)} em 30 minutos. ` +
      `A encomenda foi cancelada, o terço voltou à loja e a pessoa recebeu um email a avisar.\n\n` +
      `Se o dinheiro aparecer no banco, fala com ela: o terço pode já ter sido comprado por outra pessoa.`);
    return;
  }
  // Outro estado (uma nota mudada à mão): guarda o terço, como antes, e não cancela
  const f = folhaPecas_();
  const ate = new Date(Date.now() + ESPERA_COMPROVATIVO_DIAS * 86400000);
  lerPecas_().filter(p => p.sessao === trf_(numero) && p.estado === 'Reservado').forEach(p => f.getRange(p.linha, PECAS.ate).setValue(ate));
}

// «Cancelar a encomenda», no painel: as peças voltam à loja, a encomenda fica cancelada e quem comprou é avisado
// Serve para qualquer encomenda (Rita, 13-12-2026: «no back office tem que dar para cancelar»). Por transferência e por pagar,
// quem comprou recebe o email do cancelamento; uma encomenda paga cancela-se sem email, e o dinheiro devolve-se à parte.
function cancelarEncomenda(chave, linha) {
  confirmar_(chave);
  const enc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Encomendas');
  const r = enc.getRange(linha, 1, 1, C.token).getValues()[0];
  const numero = r[0];
  if (r[C.pago - 1] !== true && String(r[C.nota - 1]).startsWith('Transferência')) return transferenciaCaducou_(numero);
  const f = folhaPecas_();
  lerPecas_().filter(p => p.sessao === trf_(numero) || String(p.encomenda).split('|')[0] === String(numero))
    .forEach(p => f.getRange(p.linha, PECAS.estado, 1, 4).setValues([['Disponível', '', '', '']]));
  enc.getRange(linha, C.nota).setValue('Cancelada pela Rita' + (r[C.nota - 1] ? ' (' + r[C.nota - 1] + ')' : ''));
}

function transferenciaCaducou_(numero, motivo) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const enc = ss.getSheetByName('Encomendas');
  const linha = numero + 1;
  const r = enc.getRange(linha, 1, 1, C.token).getValues()[0];
  const f = folhaPecas_();
  lerPecas_().filter(p => p.sessao === trf_(numero) && p.estado === 'Reservado')
    .forEach(p => f.getRange(p.linha, PECAS.estado, 1, 3).setValues([['Disponível', '', '']]));
  if (r[0] !== numero || r[C.pago - 1] === true || !String(r[C.nota - 1]).startsWith('Transferência')) return;
  enc.getRange(linha, C.nota).setValue(motivo || 'Cancelada pela Rita: a transferência não chegou');
  const email = String(r[C.email - 1] || '');
  if (email) try {
    MailApp.sendEmail({ to: email, name: 'Sete Rosas', subject: `Sete Rosas: a encomenda n.º ${numero} foi cancelada`,
      htmlBody: emailHtml_([`Olá ${escapar_(primeiroNome_(r[2]))},`,
        'Não recebemos a transferência, por isso cancelámos a encomenda e o terço voltou à loja.',
        `Se ainda o quiseres, podes comprá-lo outra vez em <a href="${LOJA_URL}/#comprar" style="color:#9a7843">seterosas.pt</a>, enquanto estiver livre. Se já tinhas transferido, responde a este email e resolvemos.`]) });
  } catch (err) { console.error(err); }
}

// Uma encomenda por transferência que passa a MB WAY (Rita, 16-12-2026, a encomenda n.º 9): cria uma página de pagamento da
// Stripe, igual à da loja e com a marca sete_rosas, que expira à hora dada (hoje, hora de Lisboa; a Stripe pede pelo menos
// 30 minutos). As peças passam para essa sessão, e a vigia trata do resto: paga, nasce a encomenda nova e a cliente recebe a
// confirmação; expirada, o terço volta à loja. A encomenda antiga fica marcada, fora do circuito da transferência.
// Corre-se no editor, pela função linkMbwayEncomenda, e o link chega por email à Rita.
const LINK_MBWAY = { numero: 9, ate: '16:00' };
function linkMbwayEncomenda() { soNoEditor_(); return linkMbway_(LINK_MBWAY.numero, LINK_MBWAY.ate); }
function linkMbway_(numero, ateHHMM) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const enc = ss.getSheetByName('Encomendas');
  const linha = numero + 1;
  const r = enc.getRange(linha, 1, 1, C.lote).getValues()[0];
  if (r[0] !== numero || r[C.pago - 1] === true) throw new Error('A encomenda ' + numero + ' não existe ou já está paga');
  const minhas = lerPecas_().filter(p => p.sessao === trf_(numero) && p.estado === 'Reservado');
  if (!minhas.length) throw new Error('A encomenda ' + numero + ' já não tem terços reservados');
  const hoje = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd');
  const off = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'XXX');
  const expira = Math.floor(new Date(hoje + 'T' + ateHHMM + ':00' + off).getTime() / 1000);
  const m = String(r[C.morada - 1]).match(/^(.*),\s*(\d{4}-\d{3})\s+(.*)$/) || [];
  const email = String(r[C.email - 1] || '').trim();
  const nif = String(r[C.nif - 1] || '').replace(/\D/g, '');
  const s = stripe_('post', 'checkout/sessions', {
    customer_email: email, mode: 'payment', locale: 'pt', payment_method_types: ['mb_way'],
    line_items: minhas.map(p => ({ quantity: 1, price_data: { currency: 'eur', unit_amount: PRECO_TERCO * 100,
      product_data: { name: `Terço ${nomePeca_(p)}, n.º ${p.id}`, description: 'Feito à mão pelas Sete Rosas, com a pagela de como rezar o terço. Portes incluídos. Oferta desta fornada: o guia «Vamos Conhecer Jesus» em PDF, por email.', images: [fotoUrl_(p.foto)] } } })),
    custom_text: { submit: { message: `Depois de pagares, aprova o pagamento na app MB WAY. Este link é válido até hoje às ${ateHHMM}.` } },
    expires_at: expira,
    success_url: LOJA_URL + '/?pago={CHECKOUT_SESSION_ID}',
    cancel_url: LOJA_URL + '/',
    payment_intent_data: { metadata: { sete_rosas: '1', pecas: minhas.map(p => p.id).join(','), encomenda_antiga: String(numero) } },
    metadata: Object.assign({ sete_rosas: '1', pecas: minhas.map(p => p.id).join(','), encomenda_antiga: String(numero) },
      m[1] ? { nome: r[2], tel: String(r[C.tel - 1]), morada: m[1], cp: m[2], localidade: m[3], consentimento: new Date().toISOString() } : {},
      m[1] && nif ? { nif } : {}, m[1] && nif && r[C.nomeFiscal - 1] ? { nome_fiscal: String(r[C.nomeFiscal - 1]) } : {})
  });
  const f = folhaPecas_();
  minhas.forEach(p => f.getRange(p.linha, PECAS.estado, 1, 3).setValues([['Reservado', new Date(expira * 1000), s.id]]));
  enc.getRange(linha, C.nota).setValue(`Passou para MB WAY: link válido até ${ateHHMM} de ${hoje} (${s.id}). Paga, nasce uma encomenda nova; senão, o terço volta à loja`);
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `Sete Rosas: link MB WAY da encomenda n.º ${numero}`,
    `${r[2]} (${email}), ${eur_(Number(r[C.total - 1]) || 0)}, válido até hoje às ${ateHHMM}:\n\n${s.url}`);
  console.log(s.url);
  return s.url;
}

// O link MB WAY de uma encomenda por transferência expirou sem pagamento: a encomenda cancela-se sozinha, sem novo adiamento,
// e a cliente recebe o email (Rita, 16-12-2026). O terço já voltou à loja em tratarSessao_.
function linkMbwayCaducou_(numero, s) {
  const enc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Encomendas');
  const linha = numero + 1;
  const r = enc.getRange(linha, 1, 1, C.lote).getValues()[0];
  if (r[0] !== numero || r[C.pago - 1] === true || !String(r[C.nota - 1]).startsWith('Passou para MB WAY')) return;
  const hora = Utilities.formatDate(new Date(s.expires_at * 1000), 'Europe/Lisbon', 'HH:mm');
  enc.getRange(linha, C.nota).setValue(`Cancelada: o MB WAY não foi pago até às ${hora} (${s.id})`);
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `Sete Rosas: a encomenda n.º ${numero} foi cancelada`,
    `${r[2]} não pagou o link MB WAY até às ${hora}. A encomenda foi cancelada, o terço voltou à loja e ela recebeu o email a avisar.`);
  const email = String(r[C.email - 1] || '');
  if (email) MailApp.sendEmail({ to: email, name: 'Sete Rosas', subject: `Sete Rosas: a encomenda n.º ${numero} foi cancelada`,
    htmlBody: emailHtml_([`Olá ${escapar_(primeiroNome_(r[2]))},`,
      `Como o pagamento por MB WAY não chegou até às ${hora}, cancelámos a encomenda n.º ${numero} e o terço voltou à loja.`,
      `Se ainda quiseres um terço, podes comprá-lo em <a href="${LOJA_URL}/#comprar" style="color:#9a7843">seterosas.pt</a>, enquanto houver.`]) });
}

// Vê na Stripe como está uma sessão e trata dela: paga → encomenda; expirada → peças de volta à loja
function tratarSessao_(id) {
  const s = stripe_('get', 'checkout/sessions/' + encodeURIComponent(id), { expand: ['line_items'] });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const f = folhaPecas_();
    const minhas = lerPecas_().filter(p => p.sessao === s.id);
    if (s.payment_status === 'paid') {
      const ja = minhas.find(p => p.estado === 'Vendido' && p.encomenda);
      if (ja) return { pago: true, numero: Number(ja.encomenda.split('|')[0]) };
      return { pago: true, numero: encomendaPaga_(s, minhas, f) };
    }
    if (s.status === 'expired') {
      minhas.filter(p => p.estado === 'Reservado').forEach(p => f.getRange(p.linha, PECAS.estado, 1, 3).setValues([['Disponível', '', '']]));
      if (s.metadata && s.metadata.encomenda_antiga) try { linkMbwayCaducou_(Number(s.metadata.encomenda_antiga), s); } catch (err) { console.error(err); }
      return { pago: false, expirou: true };
    }
    // Pagamento a decorrer (aprovado no site, à espera da app MB WAY): a reserva estica mais 30 minutos
    if (s.status === 'complete') {
      minhas.filter(p => p.estado === 'Reservado').forEach(p => f.getRange(p.linha, PECAS.ate).setValue(new Date(Date.now() + RESERVA_MIN * 60000)));
    }
    return { pago: false };
  } finally { lock.releaseLock(); }
}

function encomendaPaga_(s, minhas, f) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cd = s.customer_details || {};
  const env = (s.collected_information && s.collected_information.shipping_details) || s.shipping_details || {};
  const a = env.address || cd.address || {};
  const morada = [env.name && env.name !== cd.name ? env.name : '', a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.state].filter(Boolean).join(', ');
  const m = s.metadata || {};
  const p = m.cp ? { nome: m.nome, email: cd.email || s.customer_email || '', tel: m.tel, entrega: 'CTT', morada: `${m.morada}, ${m.cp} ${m.localidade}`, nif: m.nif || '', nomeFiscal: m.nome_fiscal || '' }
    : { nome: cd.name || env.name || '', email: cd.email || '', tel: cd.phone || '', entrega: 'CTT', morada };
  const enc = ss.getSheetByName('Encomendas');
  const numero = primeiraVazia_(enc, C.numero) - 1;
  const total = (s.amount_total || 0) / 100;
  const guia = m.guia !== '0';
  const texto = textoPorCor_(minhas) + '\n' + (guia ? GUIA_TXT : SEM_GUIA_TXT);
  const codigo = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  enc.getRange(numero + 1, 1, 1, C.token).setValues([[numero, new Date(), p.nome, "'" + p.tel, p.entrega, p.morada, p.nif ? "'" + p.nif : '', p.nomeFiscal || '', texto,
    minhas.length, total, 'Pago por MB WAY na Stripe (' + s.id + ')', true, false, '', '', p.email, codigo]]);
  const hoje = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd HH:mm');
  minhas.forEach(x => f.getRange(x.linha, PECAS.estado, 1, 4).setValues([['Vendido', '', s.id, numero + '|' + hoje]]));
  // O stock antigo, por cor, também conta a venda
  const stock = ss.getSheetByName('Stock');
  minhas.forEach(x => {
    const i = MODELOS.indexOf(`${x.cor} · Terço`);
    if (i >= 0) { const cel = stock.getRange(i + 2, 3); cel.setValue((Number(cel.getValue()) || 0) + 1); }
  });
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `Sete Rosas: encomenda n.º ${numero} paga (${eur_(total)})`,
    `${p.nome} · ${p.tel} · ${p.email}\n\n${texto}\n\nTotal: ${eur_(total)}, pago por MB WAY.\nMorada: ${p.morada}${p.nif ? '\nQuer fatura com contribuinte: ' + p.nif + (p.nomeFiscal ? ', ' + p.nomeFiscal : '') : ''}\n\n` +
    `Folha: ${ss.getUrl()}`);
  try { confirmarPaga_(p, numero, texto, total, guia); } catch (err) { console.error(err); }
  return numero;
}

function confirmarPaga_(p, numero, texto, total, comGuia) {
  if (!p.email) return;
  const anexo = pagela_(), guia = comGuia === false ? null : guiaOferta_();
  MailApp.sendEmail({
    to: p.email, name: 'Sete Rosas', attachments: [anexo, guia].filter(Boolean),
    subject: `Sete Rosas: a tua encomenda n.º ${numero} está paga`,
    htmlBody: emailHtml_([
      `Olá ${escapar_(primeiroNome_(p.nome))},`,
      `Recebemos o teu pagamento. Obrigada!`,
      escapar_(texto).replace(/\n/g, '<br>'),
      `<b>Total: ${eur_(total)}</b>, com portes incluídos.`,
      'O teu terço já está feito. Enviamos por CTT em até 5 dias úteis, e avisamos-te quando seguir.',
      ...notaNatal_(),
      ...(guia ? ['E aqui vai a tua oferta: em anexo segue o guia <b>Vamos Conhecer Jesus</b>, em PDF, 66 páginas ilustradas para os teus filhos conhecerem Jesus, para lerem em família.'] : []),
      anexo ? 'Com o terço segue a pagela com os mistérios e como se reza. Em anexo vão as orações do terço em PDF, em português e em latim.'
        : `Com o terço segue a pagela com os mistérios e como se reza. As orações do terço, em português e em latim, estão <a href="${PAGELA_URL}" style="color:#9a7843">neste PDF</a>.`,
      'Se tiveres alguma dúvida, basta responderes a este email.'
    ])
  });
}

// De 5 em 5 minutos: as reservas com sessão aberta veem-se na Stripe (para quem pagou e fechou a página)
function vigiarReservas() {
  const agora = Date.now();
  try { lancarFornada_(); } catch (err) { console.error(err); }
  try { procurarComprovativos_(); } catch (err) { console.error(err); }
  try { registosCtt_(); } catch (err) { console.error(err); }
  try { avisarEsgotou_(); } catch (err) { console.error(err); }
  const reservadas = lerPecas_().filter(p => p.estado === 'Reservado' && p.sessao);
  const sessoes = [...new Set(reservadas.filter(p => !p.sessao.startsWith('TRF-')).map(p => p.sessao))];
  const caducadas = [...new Set(reservadas.filter(p => p.sessao.startsWith('TRF-') && p.ate && p.ate < agora).map(p => Number(p.sessao.slice(4))))];
  caducadas.forEach(n => { try { transferenciaPrazo_(n); } catch (err) { console.error(err); } });
  sessoes.forEach(id => { try { tratarSessao_(id); } catch (err) { console.error(err); } });
  // Reservas sem sessão que passaram do prazo voltam à loja
  const f = folhaPecas_();
  lerPecas_().filter(p => p.estado === 'Reservado' && !p.sessao && p.ate && p.ate < agora)
    .forEach(p => f.getRange(p.linha, PECAS.estado, 1, 3).setValues([['Disponível', '', '']]));
}

// Corre uma vez no editor: liga a vigia das reservas
function ligarVigia() {
  soNoEditor_();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'vigiarReservas').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('vigiarReservas').timeBased().everyMinutes(5).create();
}

function espera_(corpo) {
  const pedidos = pedidosEspera_(corpo, false), nome = String(corpo.nome || '').trim().slice(0, 80);
  const email = String(corpo.email || '').trim().toLowerCase().slice(0, 120);
  if (!pedidos.length || !nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json_({ ok: false, erro: 'dados' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { gravarEspera_(email, nome, pedidos, corpo.consentimento === true); } finally { lock.releaseLock(); }
  confirmarEspera_(email, nome, pedidos);
  return json_({ ok: true });
}

// Quem entra na lista de espera recebe logo um email a confirmar o que pediu (Rita, 17-12-2026): havia pessoas sem
// saber se tinham ficado inscritas ou se faltava fazer alguma coisa. O mesmo pedido repetido em 10 minutos não manda
// outro email, e uma falha no envio nunca impede a inscrição, que já ficou gravada.
function confirmarEspera_(email, nome, pedidos) {
  try {
    const t = pedidos.map(x => `${x.q} × ${x.cor === SEM_COR ? 'qualquer cor' : escapar_(nomeCor_(x.cor))}`);
    const pediste = t.length > 1 ? t.slice(0, -1).join(', ') + ' e ' + t[t.length - 1] : t[0];
    const cache = CacheService.getScriptCache();
    const k = 'conf:' + email + ':' + t.join('|');
    if (cache.get(k) || MailApp.getRemainingDailyQuota() < 20) return;   // os emails das encomendas têm prioridade
    MailApp.sendEmail({ to: email, name: 'Sete Rosas', subject: 'Sete Rosas: estás na lista de espera',
      htmlBody: emailHtml_([primeiroNome_(nome) ? `Olá ${escapar_(primeiroNome_(nome))},` : 'Olá,',
        `Ficaste na lista de espera. Pediste ${pediste}.`,
        'Não precisas de fazer mais nada. Quando sair a próxima fornada, mandamos-te um email a avisar.',
        'A lista de espera não guarda terços: são poucos, e quem comprar primeiro leva-os. Por isso, quando o email chegar, não demores.',
        'Se quiseres mudar o que pediste, volta a inscrever-te com este email, e fica valendo o pedido novo.',
        '<span style="font-size:13px;color:#85786b">Recebeste este email porque te inscreveste na lista de espera em seterosas.pt. Se não quiseres receber mais nada nosso, basta responderes a dizer.</span>']) });
    cache.put(k, '1', 600);
  } catch (e) { console.error('Confirmação da lista de espera: ' + e); }
}

// ─── O PDF «Como rezar o terço» em troca do email (13-12-2026) ───
// Quem pede o PDF no site deixa o email e autoriza o tratamento (a caixa do RGPD é obrigatória). Recebe o mesmo PDF que
// segue com as encomendas e um botão para entrar na lista de espera com um toque. O pedido fica na folha «Pedidos do PDF».
const PDFS = { data: 1, email: 2, consentimento: 3, espera: 4 };
const folhaPdf_ = () => folha_('Pedidos do PDF', ['Data', 'Email', 'Consentimento', 'Lista de espera em']);
const CONSENTIMENTO_PDF = 'Autorizo as Sete Rosas a tratar o meu email para me enviarem o PDF e me falarem dos seus terços, de acordo com o RGPD.';

// A assinatura do link do email: só quem recebeu o email consegue pôr esse endereço na lista de espera
function assinatura_(email) {
  const props = PropertiesService.getScriptProperties();
  let k = props.getProperty('SEGREDO_LINKS');
  if (!k) { k = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SEGREDO_LINKS', k); }
  return Utilities.computeHmacSha256Signature(String(email).toLowerCase(), k).slice(0, 12)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

function pedirPdf_(corpo) {
  const email = String(corpo.email || '').trim().toLowerCase().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || corpo.consentimento !== true) return json_({ ok: false, erro: 'dados' });
  const cache = CacheService.getScriptCache();
  if (cache.get('pdf:' + email)) return json_({ ok: true });          // já seguiu há minutos: não se repete o envio
  if (MailApp.getRemainingDailyQuota() < 20) return json_({ ok: false, erro: 'cheio' });   // os emails das encomendas têm prioridade
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let linha;
  try {
    const f = folhaPdf_();
    linha = primeiraVazia_(f, PDFS.email);
    f.getRange(linha, 1, 1, 3).setValues([[new Date(), email, CONSENTIMENTO_PDF]]);
  } finally { lock.releaseLock(); }
  const anexo = pagela_();
  const link = `${LOJA_URL}/?lista=${linha}&t=${assinatura_(linha + ':' + email)}`;
  MailApp.sendEmail({
    to: email, name: 'Sete Rosas',
    attachments: anexo ? [anexo] : [],
    subject: 'Sete Rosas: o teu PDF de como rezar o terço',
    htmlBody: emailHtml_([
      'Olá,',
      anexo ? 'Aqui tens o PDF <b>Como rezar o terço</b>, em anexo: os mistérios, como se reza passo a passo e as orações, em português e em latim.'
        : `Aqui tens o PDF <a href="${PAGELA_URL}" style="color:#9a7843">Como rezar o terço</a>: os mistérios, como se reza passo a passo e as orações, em português e em latim.`,
      'Somos sete irmãs e fazemos terços coloridos à mão. São poucos de cada vez, e vendemo-los por fornadas.',
      'Queres saber antes de toda a gente quando sair a próxima? Carrega no botão e ficas na lista de espera, com este email.',
      `<a href="${link}" style="display:inline-block;background:#9a7843;color:#fffdf9;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;padding:12px 22px;border-radius:999px">Quero ficar na lista de espera</a>`,
      '<span style="font-size:13px;color:#85786b">Recebeste este email porque pediste o PDF em seterosas.pt. Se não quiseres receber mais nada nosso, basta responderes a dizer.</span>'
    ])
  });
  cache.put('pdf:' + email, '1', 600);
  return json_({ ok: true });
}

// O botão do email abre o site com o número do pedido e a assinatura (o email não vai no endereço), e é o site que
// pede a entrada na lista. Abrir o link, só por si, não põe ninguém na lista: há programas de email que abrem os links sozinhos.
// Não é uma página do Apps Script porque essas falham a quem tem várias contas Google abertas no browser.
// No site a pessoa diz quantos terços quer de cada cor, ou de «Qualquer cor» (Rita, 13-12-2026); sem nada escolhido (página
// antiga ainda aberta), fica com 1 em «Qualquer cor». Quem já está à espera dessa mesma cor fica com a quantidade nova.
function entrarNaEspera_(id, t, corpo) {
  const pedidos = pedidosEspera_(corpo || {}, true);
  if (!pedidos.length) pedidos.push({ cor: SEM_COR, q: 1 });
  const linha = Math.floor(Number(id));
  if (!(linha >= 2)) return { ok: false };
  const email = String(folhaPdf_().getRange(linha, PDFS.email).getValue() || '').trim().toLowerCase();
  if (!email || String(t) !== assinatura_(linha + ':' + email)) return { ok: false };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    gravarEspera_(email, '', pedidos, true);
    const g = folhaPdf_();
    if (!g.getRange(linha, PDFS.espera).getValue()) g.getRange(linha, PDFS.espera).setValue(new Date());
  } finally { lock.releaseLock(); }
  confirmarEspera_(email, '', pedidos);
  return { ok: true };
}

// ─── O painel em seterosas.pt/painel, com a conta Google (Rita, 13-12-2026) ───
// O painel saiu do Apps Script porque no telemóvel dava problemas e não se atualizava sozinho. A página (painel/ no site)
// não tem dados: entra-se com «Entrar com Google», e cada pedido traz o token da Google, que aqui se confere com a própria
// Google (o destinatário tem de ser o nosso ID de cliente e o email tem de estar em PAINEL_EMAILS). Sem isso, não se devolve nada.
// Para dar acesso a alguém, junta-se o email aqui e publica-se o servidor.
const PAINEL_EMAILS = ['rita@azimutetotal.pt'];
const PAINEL_CLIENT_ID = '';   // o ID de cliente OAuth «Sete Rosas: painel» (Google Cloud); vazio, ninguém entra
const PAINEL_FUNCOES = { painelDados, lojaPainel, registarFeitos, marcarEncomenda, lojaAbrir, tirarPeca, pagarA, novaCompra,
  mostrarOpiniao, marcarPedido, juntarPeca, guardarStripe, editarCompra, definirProntos, cancelarEncomenda, avisarEspera, avisarEsperaAntes,
  apagarFeito, apagarCompra, prepararEnvio, desfazerLote, procurarRegistos, entregueNoBalcao };

// Devolve o email da conta, se o token é da Google, para o nosso painel, ainda válido, e de uma conta autorizada
function contaPainel_(token) {
  token = String(token || '');
  if (!PAINEL_CLIENT_ID || token.length < 100) return '';
  const cache = CacheService.getScriptCache();
  const k = 'tok:' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  const visto = cache.get(k);
  if (visto) return visto;
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return '';
  const t = JSON.parse(r.getContentText());
  const email = String(t.email || '').toLowerCase();
  const falta = Number(t.exp) * 1000 - Date.now();
  if (t.aud !== PAINEL_CLIENT_ID || String(t.email_verified) !== 'true' || !(falta > 0) ||
      !/^(https:\/\/)?accounts\.google\.com$/.test(String(t.iss)) || !PAINEL_EMAILS.includes(email)) return '';
  cache.put(k, email, Math.max(1, Math.min(300, Math.floor(falta / 1000))));
  return email;
}

function painelPedido_(corpo) {
  const email = contaPainel_(corpo.token);
  if (!email) return json_({ ok: false, erro: 'sessao' });
  const fn = PAINEL_FUNCOES[String(corpo.fn)];
  if (!fn || !Object.prototype.hasOwnProperty.call(PAINEL_FUNCOES, String(corpo.fn))) return json_({ ok: false, erro: 'funcao' });
  try {
    return json_({ ok: true, r: fn(chave_(), ...(Array.isArray(corpo.args) ? corpo.args : [])) });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, erro: String(err && err.message || err) });
  }
}

// ─── O que o painel chama ───
function lojaPainel(chave) {
  confirmar_(chave);
  const props = PropertiesService.getScriptProperties();
  const f = folhaEspera_();
  const n = primeiraVazia_(f, ESPERA.cor) - 2;
  const espera = n > 0 ? f.getRange(2, 1, n, 7).getValues().filter(r => r[1] && !r[4])
    .map(r => ({ cor: String(r[1]), nome: String(r[2]), email: String(r[3]).trim().toLowerCase(), q: qtdEspera_(r[6]),
      data: r[0] instanceof Date ? Utilities.formatDate(r[0], 'Europe/Lisbon', 'dd-MM-yyyy') : '' })) : [];
  // Quem está à espera, uma pessoa por email, com tudo o que pediu, para a Rita planear a fornada (13-12-2026)
  const porPessoa = {};
  espera.forEach(e => {
    const p = porPessoa[e.email] || (porPessoa[e.email] = { nome: '', email: e.email, data: e.data, itens: {} });
    if (e.nome && !p.nome) p.nome = e.nome;
    p.itens[e.cor] = (p.itens[e.cor] || 0) + e.q;
  });
  // Por cor: quantos terços se pedem e quantas pessoas os pedem
  const porCor = {}, pessoasPorCor = {};
  BASES.concat([SEM_COR]).forEach(b => {
    const d = espera.filter(e => e.cor === b);
    porCor[b] = d.reduce((s, e) => s + e.q, 0);
    pessoasPorCor[b] = new Set(d.map(e => e.email)).size;
  });
  const sk = props.getProperty('STRIPE_SK') || '';
  return {
    aberta: props.getProperty('LOJA_ABERTA') === 'sim', proxima: props.getProperty('LOJA_PROXIMA') || '',
    stripe: sk ? (sk.startsWith('sk_live') || sk.startsWith('rk_live') ? 'real' : 'teste') : '',
    metodo: METODO,
    esperaPorCor: porCor, esperaPessoasPorCor: pessoasPorCor,
    esperaPessoas: Object.keys(porPessoa).map(k => ({ nome: porPessoa[k].nome, email: k, data: porPessoa[k].data,
      itens: Object.keys(porPessoa[k].itens).map(c => ({ cor: c, q: porPessoa[k].itens[c] })) })), esperaTotal: new Set(espera.map(e => e.email)).size,
    pecas: lerPecas_().map(p => ({ id: p.id, cor: p.cor, quem: p.quem, foto: fotoUrl_(p.foto), estado: p.estado, encomenda: p.encomenda.split('|')[0] }))
  };
}

function lojaAbrir(chave, aberta, proxima) {
  confirmar_(chave);
  const props = PropertiesService.getScriptProperties();
  if (aberta && props.getProperty('LOJA_ABERTA') !== 'sim')
    props.setProperty('LOJA_ABERTA_EM', Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd HH:mm'));
  props.setProperty('LOJA_ABERTA', aberta ? 'sim' : 'nao');
  props.setProperty('LOJA_PROXIMA', String(proxima || '').slice(0, 80));
  return lojaPainel(chave);
}

// A chave da Stripe cola-se no painel e fica só nas propriedades do script; verifica-se logo na Stripe
function guardarStripe(chave, sk) {
  confirmar_(chave);
  sk = String(sk || '').trim();
  if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(sk)) throw new Error('Isto não parece uma chave secreta da Stripe');
  const props = PropertiesService.getScriptProperties();
  const antiga = props.getProperty('STRIPE_SK');
  props.setProperty('STRIPE_SK', sk);
  try { stripe_('get', 'balance', {}); }
  catch (err) { if (antiga) props.setProperty('STRIPE_SK', antiga); else props.deleteProperty('STRIPE_SK'); throw new Error('A Stripe não aceitou esta chave'); }
  return lojaPainel(chave);
}

// Uma fotografia de um terço: guarda-a na Drive, partilhada para quem tem o link, e junta a peça à loja.
// novo=true quando o terço acabou de ser feito (entra também no stock e no que a pessoa tem a receber).
function juntarPeca(chave, p) {
  confirmar_(chave);
  const cor = String(p.cor || '');
  if (!BASES.includes(cor) || !p.foto) throw new Error('Falta a cor ou a fotografia');
  const props = PropertiesService.getScriptProperties();
  let pasta = props.getProperty('PASTA_FOTOS') && DriveApp.getFolderById(props.getProperty('PASTA_FOTOS'));
  if (!pasta) { pasta = DriveApp.createFolder('Sete Rosas · fotografias dos terços'); props.setProperty('PASTA_FOTOS', pasta.getId()); }
  const bytes = Utilities.base64Decode(String(p.foto).replace(/^data:image\/\w+;base64,/, ''));
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const f = folhaPecas_();
    const linha = primeiraVazia_(f, PECAS.id);
    const id = linha - 1;
    // Vários terços iguais entram de uma vez com a mesma fotografia (13-12-2026): a loja mostra-os num só cartão, com a quantidade
    const n = Math.min(30, Math.max(1, Math.floor(Number(p.quantas) || 1)));
    const ficheiro = pasta.createFile(Utilities.newBlob(bytes, 'image/jpeg', `terco-${id}-${cor}.jpg`));
    ficheiro.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const quem = String(p.quem || '').trim().slice(0, 40);
    f.getRange(linha, 1, n, 9).setValues(Array.from({ length: n }, (_, i) => [id + i, new Date(), cor, quem, ficheiro.getId(), 'Disponível', '', '', '']));
    if (p.novo) {
      lock.releaseLock();
      if (quem) registarFeitos(chave, { quem, formato: 'Terço', modelo: cor, qtd: n });
      else definirProntos(chave, `${cor} · Terço`, (lerStock_()[`${cor} · Terço`] || 0) + n);
      return lojaPainel(chave);
    }
  } finally { try { lock.releaseLock(); } catch (e) {} }
  return lojaPainel(chave);
}

function tirarPeca(chave, id) {
  confirmar_(chave);
  const p = lerPecas_().find(x => x.id === Number(id));
  if (!p) throw new Error('Peça não encontrada');
  if (p.estado !== 'Disponível') throw new Error('Esta peça está reservada ou vendida');
  folhaPecas_().getRange(p.linha, PECAS.estado).setValue('Retirado');
  return lojaPainel(chave);
}

// A nota dos envios no Natal (Rita, 19-12-2026): aparece nos emails da fornada até 31-12-2026 e depois sai sozinha
const notaNatal_ = () => Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd') <= '2026-12-31'
  ? ['<i>Nota: as entregas entre 24 e 31 de dezembro podem estar sujeitas a atrasos por motivos que nos são alheios.</i>'] : [];

// O aviso antes da fornada (Rita, 19-12-2026): «hoje às 21h sai uma fornada de 25 terços». Vai a toda a lista de espera e não
// marca ninguém como avisado, para que à hora marcada todos recebam também o email de que a fornada saiu (avisarEspera).
// O número e a hora vêm do painel, porque os terços podem ainda não estar todos na loja quando este email sai.
function avisarEsperaAntes(chave, quantos, hora) {
  confirmar_(chave);
  quantos = Math.floor(Number(quantos) || 0);
  hora = String(hora || '').trim().slice(0, 20);
  if (!(quantos > 0) || !hora) throw new Error('Falta o número de terços ou a hora');
  const f = folhaEspera_();
  const n = primeiraVazia_(f, ESPERA.cor) - 2;
  if (n < 1) return 0;
  const porEmail = {};
  // Vai a toda a lista, também a quem foi avisado numa fornada anterior: a fornada de 19-12-2026 é só para a lista
  f.getRange(2, 1, n, 7).getValues().forEach(r => {
    if (!r[1]) return;
    const em = String(r[3]).trim().toLowerCase();
    if (!porEmail[em]) porEmail[em] = { nome: '', itens: [] };
    if (r[2] && !porEmail[em].nome) porEmail[em].nome = String(r[2]);
    porEmail[em].itens.push({ cor: String(r[1]), q: qtdEspera_(r[6]) });
  });
  const h = Number(Utilities.formatDate(new Date(), 'Europe/Lisbon', 'H'));
  const ola = h >= 20 || h < 6 ? 'Boa noite' : h >= 13 ? 'Boa tarde' : 'Bom dia';
  let enviados = 0;
  Object.keys(porEmail).forEach(em => {
    const p = porEmail[em];
    const t = p.itens.map(x => `${x.q} ${x.q === 1 ? 'terço' : 'terços'} ${x.cor === SEM_COR ? 'de qualquer cor' : escapar_(nomeCor_(x.cor))}`);
    const pediste = t.length > 1 ? t.slice(0, -1).join(', ') + ' e ' + t[t.length - 1] : t[0];
    MailApp.sendEmail({ to: em, name: 'Sete Rosas', subject: `Lista de Espera Sete Rosas: hoje às ${hora} sai uma fornada de ${quantos} terços`,
      htmlBody: emailHtml_([primeiroNome_(p.nome) ? `${ola} ${escapar_(primeiroNome_(p.nome))},` : `${ola},`,
        `Estás na lista de espera, por isso és das primeiras pessoas a saber: hoje, às ${hora}, sai uma fornada nova, com apenas ${quantos} terços.`,
        `Esta fornada é só para a lista de espera: às ${hora} recebes um email com um link só teu, e quem não está na lista vê a loja fechada.`,
        'E traz uma oferta: com o teu terço, oferecemos-te o guia <b>Vamos Conhecer Jesus</b> (7,99 €), em PDF. Limitado a 2 terços por compra.',
        'Enviamos o terço em até 5 dias úteis.',
        ...notaNatal_(),
        `Fazemo-los à mão, um a um, e são poucos. Quem comprar primeiro leva-os, por isso, às ${hora}, fica atenta ao teu email.`,
        '<span style="font-size:13px;color:#85786b">Recebeste este email porque te inscreveste na lista de espera em seterosas.pt. Se não quiseres receber mais nada nosso, basta responderes a este email.</span>']) });
    enviados++;
  });
  return enviados;
}

// Quando a fornada esgota (todos os terços pagos, nenhum livre nem reservado), a lista de espera recebe um email a dizer que
// esgotou e que, se conseguirmos, amanhã às 21h há outra fornada (Rita, 19-12-2026). Quem comprou nesta fornada não o recebe.
// Corre na vigia de 5 em 5 minutos, uma vez por abertura (ESGOTOU guarda a abertura a que já respondeu).
function avisarEsgotou_() {
  const props = PropertiesService.getScriptProperties();
  const abertaEm = String(props.getProperty('LOJA_ABERTA_EM') || '');
  if (props.getProperty('LOJA_ABERTA') !== 'sim' || !abertaEm || props.getProperty('ESGOTOU') === abertaEm) return;
  const agora = Date.now();
  const pecas = lerPecas_().filter(p => p.foto);
  if (pecas.some(p => livre_(p, agora) || p.estado === 'Reservado')) return;
  if (!pecas.some(p => p.estado === 'Vendido' && p.encomenda && abertaEm <= String(p.encomenda.split('|')[1] || ''))) return;
  props.setProperty('ESGOTOU', abertaEm);
  // Quem comprou desde a abertura
  const enc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Encomendas');
  const ne = primeiraVazia_(enc, 1) - 2;
  const numeros = new Set(pecas.filter(p => p.estado === 'Vendido' && p.encomenda && abertaEm <= String(p.encomenda.split('|')[1] || ''))
    .map(p => String(p.encomenda.split('|')[0])));
  const compraram = new Set(ne > 0 ? enc.getRange(2, 1, ne, C.email).getValues().filter(r => numeros.has(String(r[0])))
    .map(r => String(r[C.email - 1]).trim().toLowerCase()) : []);
  const f = folhaEspera_();
  const n = primeiraVazia_(f, ESPERA.cor) - 2;
  const nomes = {};
  if (n > 0) f.getRange(2, 1, n, 4).getValues().forEach(r => {
    const em = String(r[3]).trim().toLowerCase();
    if (r[1] && em && !compraram.has(em) && !(em in nomes)) nomes[em] = String(r[2] || '');
  });
  const h = Number(Utilities.formatDate(new Date(), 'Europe/Lisbon', 'H'));
  const ola = h >= 20 || h < 6 ? 'Boa noite' : h >= 13 ? 'Boa tarde' : 'Bom dia';
  let enviados = 0;
  Object.keys(nomes).forEach(em => {
    const nome = primeiroNome_(nomes[em]);
    try {
      MailApp.sendEmail({ to: em, name: 'Sete Rosas', subject: 'Lista de Espera Sete Rosas: a fornada esgotou',
        htmlBody: emailHtml_([nome ? `${ola} ${escapar_(nome)},` : `${ola},`,
          'A fornada desta noite esgotou: os terços saíram todos.',
          'Se não conseguiste o teu, continuas na lista de espera e não precisas de fazer nada.',
          'Se conseguirmos, amanhã fazemos mais terços e abrimos uma fornada nova às <b>21h</b>, também só para a lista de espera. Avisamos-te por email.',
          'Obrigada por esperares por nós. Fazemo-los à mão, um a um, e queremos que o teu também chegue.',
          '<span style="font-size:13px;color:#85786b">Recebeste este email porque te inscreveste na lista de espera em seterosas.pt. Se não quiseres receber mais nada nosso, basta responderes a este email.</span>']) });
      enviados++;
    } catch (e) { console.error('Aviso de esgotou a ' + em + ': ' + e); }
  });
  MailApp.sendEmail(PAINEL_EMAILS[0], 'Sete Rosas: a fornada esgotou', `A fornada esgotou e o aviso saiu para ${enviados} pessoas da lista de espera (quem comprou não o recebeu: ${compraram.size}).`);
}

// O aviso dez minutos antes da abertura (Rita, 19-12-2026): vai a toda a lista, com as opiniões de quem já recebeu o terço,
// a escolha de preço e a oferta. Corre uma vez, pelo gatilho das 21h50 (AVISO_DEZ guarda que já saiu).
const AVISO_DEZ_AS = '2026-12-19 21:50';
function avisarDezMinutos() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('AVISO_DEZ') === AVISO_DEZ_AS) return;
  props.setProperty('AVISO_DEZ', AVISO_DEZ_AS);
  const f = folhaEspera_();
  const n = primeiraVazia_(f, ESPERA.cor) - 2;
  if (n < 1) return;
  const nomes = {};
  f.getRange(2, 1, n, 4).getValues().forEach(r => {
    if (!r[1]) return;
    const em = String(r[3]).trim().toLowerCase();
    if (em && !nomes[em]) nomes[em] = String(r[2] || '');
  });
  const quantos = lojaEstado_().pecas.length || 30;
  const ops = opinioesPublicas_().slice(0, 3).map(o =>
    `<span style="display:block;background:#fdf9f3;border-left:3px solid #b56f7f;padding:10px 14px;margin:0;font-style:italic">«${escapar_(o.texto.replace(/\s+/g, ' ').trim())}»<br><span style="font-style:normal;font-size:13px;color:#85786b">${'✿'.repeat(o.rosas)} ${escapar_(o.nome)}</span></span>`);
  let enviados = 0;
  Object.keys(nomes).forEach(em => {
    const nome = primeiroNome_(nomes[em]);
    try {
      MailApp.sendEmail({ to: em, name: 'Sete Rosas', subject: 'Lista de Espera Sete Rosas: daqui a 10 minutos abrimos a venda privada',
        htmlBody: emailHtml_([nome ? `Boa noite ${escapar_(nome)},` : 'Boa noite,',
          `Daqui a 10 minutos, às 22h, abrimos a venda privada da lista de espera, com ${quantos} terços. Às 22h recebes um email com um link só teu.`,
          'Antes disso, deixamos-te o que nos escreveram as famílias que já receberam o seu terço:',
          ...ops,
          ...(semGuiaAinda_() ? ['Quando te inscreveste, o terço custava 20 €. Por isso, só hoje, podes escolher: o terço a <b>20 €</b>, pela última vez a este preço, ou a <b>25 €</b> com o ebook <b>Vamos Conhecer Jesus</b> de oferta.'] : []),
          'O ebook é de 7,99 € e foi escrito pela nossa mãe para nos ensinar quem é Jesus antes da Primeira Comunhão: 66 páginas ilustradas, em PDF, para ler em família.',
          'Limitado a 2 terços por compra. Enviamos o terço em até 5 dias úteis.',
          ...notaNatal_(),
          'São poucos e fazemo-los à mão, um a um. Às 22h, fica atenta ao teu email.',
          '<span style="font-size:13px;color:#85786b">Recebeste este email porque te inscreveste na lista de espera em seterosas.pt. Se não quiseres receber mais nada nosso, basta responderes a este email.</span>']) });
      enviados++;
    } catch (e) { console.error('Aviso das 21h50 a ' + em + ': ' + e); }
  });
  MailApp.sendEmail(PAINEL_EMAILS[0], 'Sete Rosas: o aviso das 21h50 saiu', `Saiu para ${enviados} pessoas da lista de espera.`);
}

// Avisa a lista de espera de que a pré-venda abriu. Só corre quando a Rita carrega no botão do painel.
function avisarEspera(chave) {
  confirmar_(chave);
  const f = folhaEspera_();
  const n = primeiraVazia_(f, ESPERA.cor) - 2;
  if (n < 1) return 0;
  // Uma pessoa pode estar à espera de várias cores (uma linha por cor): recebe um só email, com tudo o que pediu
  const linhas = f.getRange(2, 1, n, 7).getValues();
  const porEmail = {};
  // Salta só quem já foi avisado hoje (um segundo toque no botão não repete o email). Quem foi avisado numa fornada
  // anterior volta a receber: desde 19-12-2026 a fornada é só para a lista, e o link do email é a única forma de comprar.
  const hoje = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd');
  linhas.forEach((r, i) => {
    if (!r[1] || (r[4] instanceof Date && Utilities.formatDate(r[4], 'Europe/Lisbon', 'yyyy-MM-dd') === hoje)) return;
    const em = String(r[3]).trim().toLowerCase();
    if (!porEmail[em]) porEmail[em] = { nome: '', itens: [], linhas: [] };
    if (r[2] && !porEmail[em].nome) porEmail[em].nome = String(r[2]);
    porEmail[em].itens.push({ cor: String(r[1]), q: qtdEspera_(r[6]) });
    porEmail[em].linhas.push(i + 2);
  });
  // O email diz quantos terços há na loja nesse momento, os métodos de pagamento que a loja aceita e cumprimenta pela hora
  // a que sai (Rita, 19-12-2026, para a fornada de 25 terços)
  const loja = lojaEstado_();
  const quantos = loja.pecas.length;
  const hora = Number(Utilities.formatDate(new Date(), 'Europe/Lisbon', 'H'));
  const ola = hora >= 20 || hora < 6 ? 'Boa noite' : hora >= 13 ? 'Boa tarde' : 'Bom dia';
  let enviados = 0;
  Object.keys(porEmail).forEach(em => {
    const p = porEmail[em];
    const t = p.itens.map(x => `${x.q} ${x.q === 1 ? 'terço' : 'terços'} ${x.cor === SEM_COR ? 'de qualquer cor' : escapar_(nomeCor_(x.cor))}`);
    const pediste = t.length > 1 ? t.slice(0, -1).join(', ') + ' e ' + t[t.length - 1] : t[0];
    MailApp.sendEmail({ to: em, name: 'Sete Rosas',
      subject: quantos ? `Lista de Espera Sete Rosas: acabámos de abrir, com ${quantos} terços` : 'Lista de Espera Sete Rosas: acabámos de abrir',
      htmlBody: emailHtml_([primeiroNome_(p.nome) ? `${ola} ${escapar_(primeiroNome_(p.nome))},` : `${ola},`,
        // O das 22h é simples: o que conta (preço, oferta, opiniões) foi no aviso das 21h50 (Rita, 19-12-2026)
        `Acabámos de abrir a venda privada da lista de espera${quantos ? `, com ${quantos} terços` : ''}.`,
        'O botão aqui em baixo é só teu, por isso não o partilhes.',
        `<a href="${LOJA_URL}/?l=${acessoLista_(em)}#comprar" style="display:inline-block;background:#9a7843;color:#fffdf9;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;padding:12px 22px;border-radius:999px">Escolher o meu terço</a>`,
        '<span style="font-size:13px;color:#85786b">Recebeste este email porque te inscreveste na lista de espera em seterosas.pt. Se não quiseres receber mais nada nosso, basta responderes a este email.</span>']) });
    p.linhas.forEach(l => f.getRange(l, ESPERA.avisado).setValue(new Date()));
    enviados++;
  });
  return enviados;
}

// Lançamento agendado de uma fornada (Rita, 19-12-2026). Com FORNADA_AS preenchido, a vigia (de 5 em 5 minutos), à primeira
// volta depois dessa hora, abre a loja e avisa a lista de espera, uma vez só. Se passou mais de 2 horas, ou se não há terços
// na loja, não lança nada e avisa a Rita. No fim, a Rita recebe um email com o que aconteceu. Vazio, não faz nada.
const FORNADA_AS = '2026-12-19 22:00';   // 'yyyy-MM-dd HH:mm', hora de Lisboa (a fornada da lista, a pedido da Rita a 19-12-2026)
// O gatilho à hora certa chama esta função; a vigia de 5 em 5 minutos fica de reserva. Só corre uma vez (FORNADA_FEITA).
function lancarFornadaAgendada() { lancarFornada_(); }
function lancarFornada_() {
  if (!FORNADA_AS) return;
  const quando = Utilities.parseDate(FORNADA_AS, 'Europe/Lisbon', 'yyyy-MM-dd HH:mm').getTime();
  const agora = Date.now();
  if (agora < quando) return;
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    if (props.getProperty('FORNADA_FEITA') === FORNADA_AS) return;
    props.setProperty('FORNADA_FEITA', FORNADA_AS);
  } finally { lock.releaseLock(); }
  const rita = PAINEL_EMAILS[0];
  const quantos = lojaEstado_().pecas.length;
  if (agora - quando > 2 * 3600000 || !quantos) {
    MailApp.sendEmail(rita, 'Sete Rosas: a fornada das ' + FORNADA_AS.slice(11) + ' não foi lançada',
      !quantos ? 'Não havia terços disponíveis na loja, por isso não abri a loja nem mandei emails.'
        : 'A vigia só correu mais de 2 horas depois da hora marcada, por isso não abri a loja nem mandei emails.');
    return;
  }
  const chave = chave_();
  if (props.getProperty('LOJA_ABERTA') !== 'sim') lojaAbrir(chave, true, '');
  const enviados = avisarEspera(chave);
  MailApp.sendEmail(rita, `Sete Rosas: a fornada abriu, com ${quantos} terços`,
    `A loja abriu às ${Utilities.formatDate(new Date(), 'Europe/Lisbon', 'HH:mm')} com ${quantos} terços, e a lista de espera recebeu ${enviados} emails.`);
}

// ─── Envios em lote (Rita, 15-12-2026) ───
// No painel escolhem-se as encomendas pagas e carrega-se em «Preparar envio»: ficam num lote (coluna S), e o painel faz o ficheiro
// dos CTT, as etiquetas, as cartinhas e a lista para picar. O ficheiro carrega-se em ctt.pt, à mão (é a conta CTT da Rita e
// paga-se ao balcão). Os CTT mandam um email com o código RU de cada envelope: a vigia lê-o e põe cada código na encomenda.
// Depois do balcão, «Entregue no balcão» marca o lote como enviado e manda a cada cliente o email com o código.

function loteTexto_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Lisbon', 'yyyy-MM-dd HH:mm');
  return String(v || '');
}

function folhaEncomendas_() {
  const enc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Encomendas');
  if (!enc.getRange(1, C.lote).getValue()) enc.getRange(1, C.lote).setValue('Lote de envio').setFontWeight('bold');
  return enc;
}

function encomendasDoLote_(enc, lote) {
  const n = primeiraVazia_(enc, C.numero) - 2;
  if (n < 1) return [];
  return enc.getRange(2, 1, n, C.lote).getValues().map((r, i) => ({ r, linha: i + 2 }))
    .filter(x => loteTexto_(x.r[C.lote - 1]) === lote && x.r[C.enviado - 1] !== true && !String(x.r[C.nota - 1]).startsWith('Cancelada'));
}

function prepararEnvio(chave, linhas) {
  confirmar_(chave);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const enc = folhaEncomendas_();
    const lote = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd HH:mm');
    let n = 0;
    (linhas || []).forEach(linha => {
      linha = Number(linha);
      if (!(linha >= 2)) return;
      const r = enc.getRange(linha, 1, 1, C.lote).getValues()[0];
      // só as pagas, por enviar, não canceladas e ainda sem lote
      if (r[C.pago - 1] !== true || r[C.enviado - 1] === true || String(r[C.nota - 1]).startsWith('Cancelada') || r[C.lote - 1]) return;
      enc.getRange(linha, C.lote).setNumberFormat('@').setValue(lote);
      n++;
    });
    return { lote, n };
  } finally { lock.releaseLock(); }
}

// Tira as encomendas do lote (as que ainda não seguiram) e apaga os códigos que a vigia lá tinha posto
function desfazerLote(chave, lote) {
  confirmar_(chave);
  const enc = folhaEncomendas_();
  const lista = encomendasDoLote_(enc, String(lote));
  lista.forEach(x => { enc.getRange(x.linha, C.lote).setValue(''); enc.getRange(x.linha, C.registo).setValue(''); });
  return lista.length;
}

function procurarRegistos(chave) {
  confirmar_(chave);
  return registosCtt_();
}

const sem_ = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Lê os emails dos CTT («Complete o seu envio de Correio Registado Nacional…») chegados depois de cada lote, e põe o código RU
// na encomenda com o mesmo nome e a mesma localidade. Só quando há uma encomenda e uma só: na dúvida, fica para a Rita.
function registosCtt_() {
  const enc = folhaEncomendas_();
  const n = primeiraVazia_(enc, C.numero) - 2;
  if (n < 1) return 0;
  const linhas = enc.getRange(2, 1, n, C.lote).getValues().map((r, i) => ({ r, linha: i + 2 }));
  const usados = new Set(linhas.map(x => String(x.r[C.registo - 1]).trim()).filter(Boolean));
  const faltam = linhas.filter(x => x.r[C.lote - 1] && x.r[C.enviado - 1] !== true && !String(x.r[C.registo - 1]).trim() &&
    !String(x.r[C.nota - 1]).startsWith('Cancelada'));
  if (!faltam.length) return 0;
  const desde = Math.min(...faltam.map(x => loteData_(x.r[C.lote - 1])));
  const dia = Utilities.formatDate(new Date(desde - 86400000), 'Europe/Lisbon', 'yyyy/MM/dd');
  const envios = [];
  GmailApp.search(`from:ctt.pt subject:"Correio Registado" after:${dia}`, 0, 20).forEach(fio => fio.getMessages().forEach(m => {
    if (m.getDate().getTime() < desde) return;
    const re = /C[óo]digo do envio:\s*(R[A-Z]\d{9}PT)\s*[\r\n]+\s*-\s*Destinat[áa]rio:\s*([^\r\n]+)[\r\n]+\s*-\s*Localidade:\s*([^\r\n]+)/g;
    let k;
    while ((k = re.exec(m.getPlainBody()))) envios.push({ codigo: k[1], nome: sem_(k[2]), loc: sem_(k[3]), quando: m.getDate().getTime() });
  }));
  let postos = 0;
  envios.forEach(e => {
    if (usados.has(e.codigo)) return;
    const cand = faltam.filter(x => !x.feito && loteData_(x.r[C.lote - 1]) <= e.quando &&
      sem_(String(x.r[C.nome - 1]).trim().replace(/\s+/g, ' ').slice(0, 50)) === e.nome && localidade_(x.r[C.morada - 1]) === e.loc);
    if (cand.length !== 1) return;
    enc.getRange(cand[0].linha, C.registo).setValue(e.codigo);
    cand[0].feito = true; usados.add(e.codigo); postos++;
  });
  return postos;
}

function loteData_(v) {
  if (v instanceof Date) return v.getTime();
  const k = String(v).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
  if (!k) return 0;
  return Utilities.parseDate(k[0], 'Europe/Lisbon', 'yyyy-MM-dd HH:mm').getTime();
}

// A localidade da morada, como vai no ficheiro dos CTT: o que vem depois do código postal
function localidade_(m) {
  const k = String(m || '').replace(/\s+/g, ' ').trim().replace(/,$/, '').match(/,?\s*(\d{4}-\d{3})\s+([^0-9]+)$/);
  return k ? sem_(k[2].trim().slice(0, 50)) : '';
}

// Depois do balcão: o lote todo passa a enviado, e cada cliente recebe o email com o código do registo
function entregueNoBalcao(chave, lote) {
  confirmar_(chave);
  const enc = folhaEncomendas_();
  const lista = encomendasDoLote_(enc, String(lote));
  lista.forEach(x => {
    enc.getRange(x.linha, C.enviado).setValue(true);
    try { avisarEnvio_(enc.getRange(x.linha, 1, 1, C.token).getValues()[0]); } catch (err) { console.error(err); }
  });
  return lista.length;
}
