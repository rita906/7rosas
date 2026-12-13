# Gera o index.html do site a partir de loja/index.src.html (a mesma fonte da pré-visualização no Claude)
import pathlib
raiz = pathlib.Path(__file__).parent
# O link do checkout da Hotmart para o e-book «Vamos Conhecer Jesus» (Rita e Bernardo, 13-12-2026).
# Enquanto estiver vazio, o botão diz «Disponível em breve»; com o link, passa a «Comprar o e-book».
EBOOK_CHECKOUT = 'https://pay.hotmart.com/G108944067R'
EBOOK_BOTAO = (f'<a class="btn" id="ebookBt" href="{EBOOK_CHECKOUT}" rel="noopener">Comprar o guia</a>' if EBOOK_CHECKOUT
               else '<a class="btn" id="ebookBt" href="#ebook" aria-disabled="true">Disponível em breve</a>')
s = (raiz / 'loja/index.src.html').read_text(encoding='utf-8')
i = s.index('<nav class="topbar"')
head = s[:i].replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '')
reset = ('<style>body{margin:0;font-size:14px}img{max-width:100%}[hidden]{display:none!important}'
         ':root{padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}</style>\n')
html = ('<!doctype html>\n<html lang="pt-PT">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
        '<meta name="description" content="Terços coloridos, feitos à mão por sete irmãs, com a pagela de como rezar o terço. Ad Iesum per Mariam.">\n'
        '<meta property="og:title" content="Sete Rosas">\n<meta property="og:description" content="Um terço de cada vez, até à paz no mundo.">\n'
        '<meta property="og:image" content="https://seterosas.pt/img/logo.jpg">\n<link rel="icon" href="img/logo.jpg">\n'
        + reset + head + '</head>\n<body>\n' + s[i:] + '\n</body>\n</html>\n')
html = html.replace('__LOGO__', 'img/logo.jpg').replace('__ROSAS__', 'img/rosas.jpg').replace('__COMO__', 'img/como-rezar.jpg').replace('__EBOOK_CAPA__', 'img/ebook-capa.jpg').replace('__EBOOK_P1__', 'img/ebook-p1.jpg').replace('__EBOOK_P2__', 'img/ebook-p2.jpg').replace('__EBOOK_P3__', 'img/ebook-p3.jpg').replace('__EBOOK_P4__', 'img/ebook-p4.jpg').replace('__EBOOK_BOTAO__', EBOOK_BOTAO)
assert '__EBOOK_' not in html and '__LOGO__' not in html and '__ROSAS__' not in html and '__COMO__' not in html
(raiz / 'index.html').write_text(html, encoding='utf-8')

# ─── O painel em seterosas.pt/painel (Rita, 13-12-2026) ───
# Gera painel/index.html a partir de folha/Painel.html, o mesmo ficheiro do painel do Apps Script, para haver uma só versão.
# A página não tem dados nenhuns: entra-se com a conta Google, e o servidor só responde a contas da lista PAINEL_EMAILS
# (folha/Codigo.gs). Atualiza-se sozinha de minuto a minuto e quando se volta a ela, se não se estiver a escrever num campo.
PAINEL_CLIENT_ID = ''   # o mesmo ID de cliente que PAINEL_CLIENT_ID em folha/Codigo.gs
API = 'https://script.google.com/macros/s/AKfycbzDHMQaDLvuKFeFQKKcO9V5Hv6wFDiDo6OFAEM8Lc2cZCOvasNbtkcBbx-hNLXzr__Peg/exec'
p = (raiz / 'folha/Painel.html').read_text(encoding='utf-8')
def troca(txt, a, b):
    assert txt.count(a) == 1, a
    return txt.replace(a, b)
p = troca(p, '<meta name="viewport" content="width=device-width,initial-scale=1">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">\n<meta name="robots" content="noindex,nofollow">\n'
  '<link rel="icon" href="../img/logo.jpg">\n<link rel="apple-touch-icon" href="../img/logo.jpg">\n'
  '<script src="https://accounts.google.com/gsi/client" async></script>')
p = troca(p, '</style>', '''.entrar{position:fixed;inset:0;z-index:100;background:var(--bg);display:grid;place-items:center;padding:24px}
.entrar .card{max-width:380px;width:100%;text-align:center;justify-items:center}
.entrar img{width:72px;height:72px;border-radius:50%}
.sair{display:block;margin:0 auto;background:none;border:0;color:var(--muted);font:inherit;font-size:14px;text-decoration:underline;cursor:pointer}
</style>''')
p = troca(p, '<body>', '''<body>
<div class="entrar" id="entrar" hidden>
  <div class="card">
    <img src="../img/logo.jpg" alt="">
    <h2>Sete Rosas</h2>
    <p class="lead" id="entrarTxt">Entra com a tua conta Google para abrir o painel.</p>
    <div id="entrarBt"></div>
  </div>
</div>''')
p = troca(p, "const CHAVE = '<?= chave ?>';", f'''const API = "{API}", CLIENT_ID = "{PAINEL_CLIENT_ID}";
// A sessão: o token da Google fica guardado neste browser até expirar (uma hora); depois a Google renova-o sozinha
let TOKEN = localStorage.getItem("sr_token") || "";
const expira = t => {{ try {{ return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000; }} catch (e) {{ return 0; }} }};
function pedirEntrada(msg) {{
  TOKEN = ""; localStorage.removeItem("sr_token");
  $("entrarTxt").textContent = msg || "Entra com a tua conta Google para abrir o painel.";
  $("entrar").hidden = false;
  if (!CLIENT_ID) {{ $("entrarTxt").textContent = "Falta ligar a entrada com Google (o ID de cliente)."; return; }}
  const ir = () => {{
    if (!window.google || !google.accounts) return setTimeout(ir, 200);
    google.accounts.id.initialize({{ client_id: CLIENT_ID, auto_select: true, callback: r => {{
      TOKEN = r.credential; localStorage.setItem("sr_token", TOKEN); $("entrar").hidden = true; carregar(); carregarLoja();
    }} }});
    google.accounts.id.renderButton($("entrarBt"), {{ theme: "outline", size: "large", text: "signin_with", shape: "pill", locale: "pt-PT" }});
    google.accounts.id.prompt();
  }};
  ir();
}}''')
p = troca(p, "  return new Promise((ok, falha) => google.script.run.withSuccessHandler(ok).withFailureHandler(falha)[fn](CHAVE, ...args));",
'''  if (!TOKEN || expira(TOKEN) < Date.now() + 30000) { pedirEntrada("A sessão terminou. Entra outra vez."); return Promise.reject(new Error("sessao")); }
  return fetch(API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ tipo: "painel", token: TOKEN, fn, args }) })
    .then(r => r.json()).then(j => {
      if (j.ok) return j.r;
      if (j.erro === "sessao") pedirEntrada("Esta conta não tem acesso ao painel, ou a sessão terminou.");
      throw new Error(j.erro || "erro");
    });''')
p = troca(p, '''carregar();
carregarLoja();
</script>''', '''// Entra-se primeiro; depois o painel atualiza-se de minuto a minuto e quando se volta a ele, se não se estiver a escrever
const aEscrever = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
const atualizarSo = () => { if (TOKEN && document.visibilityState === "visible" && !aEscrever()) { carregar(); carregarLoja(); } };
setInterval(atualizarSo, 60000);
document.addEventListener("visibilitychange", atualizarSo);
const sair = document.createElement("button"); sair.type = "button"; sair.className = "sair"; sair.textContent = "Sair";
sair.onclick = () => { if (window.google && google.accounts) google.accounts.id.disableAutoSelect(); pedirEntrada(); };
document.querySelector(".wrap").append(sair);
if (TOKEN && expira(TOKEN) > Date.now() + 30000) { carregar(); carregarLoja(); } else pedirEntrada();
</script>''')
assert '<?' not in p and 'google.script' not in p
(raiz / 'painel').mkdir(exist_ok=True)
(raiz / 'painel/index.html').write_text(p, encoding='utf-8')
