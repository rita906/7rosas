# Folha de envios das Sete Rosas (Rita, 14-12-2026).
# Lê as encomendas pagas e por enviar e faz uma página para imprimir em A4:
#   página 1: a lista de verificação (o que vai em cada envelope) e quantos terços tirar de cada cor;
#   depois, duas encomendas por folha, cada uma com a etiqueta (destinatário e remetente) e a cartinha com o nome.
# Corta-se cada folha em quatro (A6): a etiqueta cola-se no envelope, a cartinha vai lá dentro com o terço e a pagela.
#
# Uso: python3 -I envios/gerar.py <encomendas.json> <saida.html> [--cartas]
# Com --cartas sai só a lista de verificação e as cartinhas, quatro por A4, cada uma com o terço da encomenda
# (Rita, 14-12-2026: as etiquetas dos CTT põe-nas o balcão, e a carta diz o que vai no envelope).
# Com --etiquetas sai só a etiqueta de cada envelope, quatro por A4: cada uma um pouco mais pequena que A6
# (138 x 95 mm, deitada), com o remetente em cima à esquerda e o destinatário em baixo à direita, como pedem os CTT.
# O JSON é uma lista com numero, nome, tel, morada, tercos, pago, enviado, nota (as colunas da folha Encomendas).
# A página gerada tem dados pessoais: grava-se fora do repositório (que vai para o GitHub Pages), nunca aqui dentro.
import sys, json, html, re
from collections import Counter

enc = json.load(open(sys.argv[1], encoding='utf-8'))
lista = [o for o in enc if o['pago'] and not o['enviado'] and not str(o.get('nota', '')).startswith('Cancelada')]
lista.sort(key=lambda o: float(o['numero']))

PEQ = {'da', 'de', 'do', 'das', 'dos', 'e'}
def nome_bonito(n):
    return ' '.join(p if p.lower() in PEQ and i else p[:1].upper() + p[1:] for i, p in enumerate(str(n).split()))
def primeiro(n):
    return nome_bonito(n).split()[0] if str(n).strip() else ''
def morada(m):
    # "Rua X, 4920-112 Reboreda" -> ["Rua X", "4920-112 REBOREDA"]
    m = re.sub(r'\s+', ' ', str(m)).strip().rstrip(',')
    k = re.search(r',?\s*(\d{4}-\d{3})\s+([^0-9]+)$', m)
    if not k: return [m]
    rua = m[:k.start()].strip().rstrip(',').replace(',,', ',')
    # há quem escreva o código postal também na rua (encomenda 20, 13-12-2026): tira-se o repetido
    rua = re.sub(r',?\s*' + k.group(1) + r'\s+[^,]*$', '', rua).strip().rstrip(',')
    return [rua, f'{k.group(1)} {k.group(2).upper()}']
def num(o): return str(int(float(o['numero'])))
def linhas_tercos(o): return [l.strip() for l in str(o['tercos']).split('\n') if l.strip()]
e = html.escape

cores = Counter()
for o in lista:
    for l in linhas_tercos(o):
        k = re.match(r'(\d+)\s*×\s*Terço\s+(.+)', l)
        if k: cores[k.group(2)] += int(k.group(1))

# o que se pica à mão em cada envelope (Rita, 14-12-2026)
COLS = ['Terço', 'Pagela', 'Carta', 'Saquinho', 'Envelope', 'Etiqueta', 'Enviado']
lin_check = ''.join(
    f'<tr><td class="n">{num(o)}</td><td>{e(nome_bonito(o["nome"]))}<br><small>{e(morada(o["morada"])[-1])}</small></td>'
    f'<td class="dentro">{"<br>".join(e(re.sub(r"^1\s*×\s*", "", l).replace("Terço ", "")) for l in linhas_tercos(o))}</td>'
    + '<td class="box">☐</td>' * len(COLS) + '</tr>'
    for o in lista)
resumo = ' · '.join(f'<b>{n}</b> {e(c)}' for c, n in sorted(cores.items()))

def par(o):
    m = morada(o['morada'])
    return f'''<div class="a6 etiqueta">
  <div class="rem"><span class="lbl">Remetente</span><div class="remTxt"></div></div>
  <div class="dest"><span class="lbl">Destinatário</span>
    <p class="nome">{e(nome_bonito(o["nome"]))}</p>
    {''.join(f'<p>{e(l)}</p>' for l in m)}
    <p class="tel">Tel. {e(str(o["tel"]))}</p>
  </div>
  <div class="conf">N.º {num(o)} · {e(" + ".join(linhas_tercos(o)))}</div>
</div>
'''+carta(o)

def carta(o):
    t = ' + '.join(re.sub(r'^1\s*×\s*', '', l) for l in linhas_tercos(o))
    return f'''<div class="a6 carta" data-nome="{e(primeiro(o["nome"]))}"><div class="cartaTxt"></div>
<div class="terco"><span>{'Os teus terços' if len(linhas_tercos(o)) > 1 or not t.startswith('Terço') else 'O teu terço'}:</span> {e(t)}<small>N.º {num(o)} · {e(nome_bonito(o["nome"]))}</small></div>
<img class="logo" src="https://seterosas.pt/img/logo.jpg" alt=""></div>'''

SO_CARTAS = '--cartas' in sys.argv
SO_ETIQ = '--etiquetas' in sys.argv
SO_LISTA = '--lista' in sys.argv  # só a lista de verificação, para picar à mão
REM = 'Sete Rosas · Azimute Total, Lda.\nAv. D. José Alves Correia da Silva, 282, 5.º A\n2495-402 FÁTIMA'

def etiqueta(o):
    m = morada(o['morada'])
    return f'''<div class="a6"><div class="et">
  <div class="etRem"><span class="lbl">Remetente</span><div class="remTxt"></div></div>
  <div class="etDest"><span class="lbl">Destinatário</span>
    <p class="nome">{e(nome_bonito(o["nome"]))}</p>{''.join(f'<p>{e(l)}</p>' for l in m)}</div>
  <div class="etN">N.º {num(o)}</div>
</div></div>'''
folhas = ''
passo = 4 if SO_CARTAS or SO_ETIQ else 2
fazer = etiqueta if SO_ETIQ else carta if SO_CARTAS else par
for i in range(0, len(lista), passo):
    folhas += '<div class="folha' + (' etq' if SO_ETIQ else '') + '">' + ''.join(fazer(o) for o in lista[i:i+passo]) + '</div>'

pagina = f'''<!doctype html>
<html lang="pt-PT"><head><meta charset="utf-8"><title>Sete Rosas: envios</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,600;1,400&family=Inter:wght@400;600;700&display=swap">
<style>
@page{{size:A4;margin:0}}
*{{box-sizing:border-box}}
body{{margin:0;font-family:Inter,system-ui,sans-serif;color:#4b4038;background:#eee}}
.barra{{max-width:210mm;margin:16px auto;background:#fffdf9;border-radius:16px;padding:18px 20px;display:grid;gap:12px;font-size:15px}}
.barra h1{{margin:0;font-size:22px;color:#9a7843}}
.barra label{{font-weight:600;display:grid;gap:4px}}
.barra textarea,.barra input{{font:inherit;padding:8px 10px;border:1px solid #d9c39b;border-radius:10px;width:100%}}
.barra button{{font:inherit;font-weight:700;background:#9a7843;color:#fff;border:0;border-radius:999px;padding:12px 22px;cursor:pointer;justify-self:start}}
.barra .nota{{color:#85786b;font-size:13px}}
.folha{{width:210mm;height:297mm;margin:0 auto 12px;background:#fff;display:grid;grid-template-columns:105mm 105mm;grid-template-rows:148.5mm 148.5mm;page-break-after:always;break-after:page;overflow:hidden}}
.a6{{border:.2mm dashed #ccc;padding:9mm 8mm;position:relative;overflow:hidden}}
.lbl{{font-size:7.5pt;letter-spacing:.14em;text-transform:uppercase;color:#9a7843;font-weight:700}}
.rem{{font-size:9pt;line-height:1.35;white-space:pre-line}}
.dest{{margin-top:12mm;padding:6mm 0 0 4mm;border-top:.3mm solid #4b4038}}
.dest p{{margin:0;font-size:13.5pt;line-height:1.35;font-weight:600}}
.dest .nome{{font-size:16pt;font-weight:700;margin:1mm 0 1.5mm}}
.dest .tel{{font-size:10pt;font-weight:400;margin-top:2mm}}
.conf{{position:absolute;left:8mm;right:8mm;bottom:6mm;font-size:8pt;color:#85786b}}
.carta{{font-family:"EB Garamond",Georgia,serif;font-size:12.5pt;line-height:1.42;background:#fdf9f3;display:flex;flex-direction:column}}
.cartaTxt p{{margin:0 0 2.6mm}}
.cartaTxt .ola{{font-size:15pt;color:#9a7843;font-style:italic}}
.cartaTxt .ig{{font-weight:600;color:#b56f7f}}
.cartaTxt .ass{{font-style:italic;margin-top:3mm}}
.terco{{margin-top:auto;padding-top:2mm;border-top:.2mm solid #e5d6bd;font-family:Inter,system-ui,sans-serif;font-size:9pt;font-weight:600;color:#4b4038}}
.terco span{{color:#9a7843;font-weight:400}}
.terco small{{display:block;font-weight:400;color:#85786b;font-size:7.5pt;margin-top:.6mm}}
.logo{{width:14mm;margin:2mm auto 0;display:block;border-radius:50%}}
.check{{width:210mm;min-height:297mm;margin:0 auto 12px;background:#fff;padding:14mm 12mm;page-break-after:always;break-after:page}}
.check h2{{margin:0 0 2mm;font-size:18pt;color:#9a7843}}
.check .resumo{{margin:0 0 6mm;font-size:11pt}}
.check table{{width:100%;border-collapse:collapse;font-size:9.5pt}}
.check th,.check td{{border-bottom:.2mm solid #ece2d3;padding:1.6mm 1.5mm;text-align:left;vertical-align:top}}
.check th{{font-size:8pt;text-transform:uppercase;letter-spacing:.06em;color:#85786b}}
.check td.n{{font-weight:700;font-size:11pt}} .check td.box{{text-align:center;font-size:16pt;line-height:1}}
.check small{{color:#85786b}}
.check tr{{break-inside:avoid}} .check td.dentro{{font-weight:600;font-size:10.5pt}}
.etq .a6{{padding:0;border:0;display:flex;align-items:center;justify-content:center}}
.et{{flex:none;width:138mm;height:95mm;transform:rotate(90deg);border:.3mm dashed #bbb;position:relative;padding:6mm 7mm;font-family:Inter,system-ui,sans-serif}}
.etRem{{font-size:8.5pt;line-height:1.35;white-space:pre-line;max-width:70mm}}
.etDest{{position:absolute;right:8mm;bottom:9mm;width:82mm}}
.etDest p{{margin:0;font-size:12.5pt;line-height:1.35;font-weight:600}}
.etDest .nome{{font-size:14pt;font-weight:700;margin:1mm 0 1mm}}
.etN{{position:absolute;left:7mm;bottom:5mm;font-size:7pt;color:#aaa}}
@media print{{body{{background:#fff}} .barra{{display:none}} .folha,.check{{margin:0}}}}
</style></head><body>
<div class="barra">
  <h1>Envios das Sete Rosas: {len(lista)} encomendas, {sum(cores.values())} terços</h1>
  <label{' style="display:none"' if SO_CARTAS else ''}>Remetente (fica guardado neste computador)
    <textarea id="rem" rows="4" placeholder="Sete Rosas&#10;Rua ...&#10;0000-000 LOCALIDADE"></textarea></label>
  <label{' style="display:none"' if SO_ETIQ else ''}>Instagram das Sete Rosas<input id="ig" placeholder="@seterosas"></label>
  <label{' style="display:none"' if SO_ETIQ else ''}>Texto da cartinha ({{nome}} troca-se pelo primeiro nome; uma linha em branco separa parágrafos)
    <textarea id="txt" rows="9"></textarea></label>
  <button type="button" onclick="print()">Imprimir</button>
  <p class="nota">Imprime em A4, a 100% (sem «ajustar à página»). A 1.ª folha é a lista de verificação; nas outras, cada linha é uma encomenda: corta pelas linhas tracejadas, a etiqueta cola-se no envelope e a cartinha vai lá dentro.</p>
</div>
<div class="check"{' style="display:none"' if SO_ETIQ else ''}>
  <h2>Lista de verificação · {len(lista)} envelopes</h2>
  <p class="resumo">Tirar do stock: {resumo}</p>
  <table><thead><tr><th>N.º</th><th>Para quem</th><th>O que vai dentro</th>{''.join(f'<th>{c}</th>' for c in COLS)}</tr></thead>
  <tbody>{lin_check}</tbody></table>
</div>
{'' if SO_LISTA else folhas}
<script>
const TXT = "{{nome}}\\n\\nObrigada por teres encomendado o teu terço às Sete Rosas. Foi feito à mão, conta a conta, por uma de nós.\\n\\nEsperamos que o rezes muitas vezes, sozinha ou em família, e que te leve sempre mais perto de Jesus, pelas mãos de Maria.\\n\\nTemos um pedido: quando rezares com ele, tira uma fotografia e partilha-a no Instagram, a marcar {{instagram}}. Assim mais famílias descobrem o terço, e é essa a nossa missão.\\n\\nCom carinho,\\na Rita e as Sete Rosas";
const $ = id => document.getElementById(id);
const esc = s => s.replace(/[&<>"]/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}})[c]);
$('rem').value = localStorage.getItem('sr_rem') || {json.dumps(REM)};
$('ig').value = localStorage.getItem('sr_ig') || '@seterosas';
$('txt').value = localStorage.getItem('sr_txt') || TXT;
function aplicar(){{
  localStorage.setItem('sr_rem', $('rem').value); localStorage.setItem('sr_ig', $('ig').value); localStorage.setItem('sr_txt', $('txt').value);
  document.querySelectorAll('.remTxt').forEach(d => d.textContent = $('rem').value || 'Escreve o remetente lá em cima');
  document.querySelectorAll('.carta').forEach(c => {{
    const ps = $('txt').value.split(/\\n\\s*\\n/).map((p, i) => {{
      let h = esc(p.trim()).replace(/\\n/g, '<br>')
        .replace('{{nome}}', esc(c.dataset.nome))
        .replace('{{instagram}}', '<span class="ig">' + esc($('ig').value) + '</span>');
      return i === 0 ? '<p class="ola">Olá ' + h + ',</p>' : '<p>' + h + '</p>';
    }});
    if (ps.length > 1) ps[ps.length - 1] = ps[ps.length - 1].replace('<p>', '<p class="ass">');
    c.querySelector('.cartaTxt').innerHTML = ps.join('');
  }});
}}
['rem', 'ig', 'txt'].forEach(id => $(id).addEventListener('input', aplicar));
aplicar();
</script>
</body></html>'''
open(sys.argv[2], 'w', encoding='utf-8').write(pagina)
print(f'{len(lista)} encomendas, {sum(cores.values())} terços: {dict(cores)}')
