# Sete Rosas

Terços e dezenas de bolso feitos à mão por sete irmãs. Ad Iesum per Mariam.
A missão: que todas as famílias rezem o terço, pelas mãos das crianças.

## Onde vive cada coisa
- Loja: `index.html`, gerado por `python3 construir.py` a partir de `loja/index.src.html`. Publicada no GitHub Pages com o domínio seterosas.pt (ficheiro CNAME).
- Encomendas, stock, custos, pedidos e opiniões: Google Sheet "Sete Rosas: gestão", com o código em `folha/` (Apps Script). O código copia-se para o editor da folha e publica-se como app web (versão nova a cada mudança).
- Back office: a página Painel servida pela app web, com chave. O link está em PAINEL-PRIVADO.txt, que não vai para o GitHub.
- Painel novo em seterosas.pt/painel (Rita, 13-12-2026), porque o do Apps Script dava problemas no telemóvel e não se atualizava sozinho: gera-se de `folha/Painel.html` com `python3 construir.py` (pasta `painel/`), entra-se com a conta Google, e o servidor só responde a contas da lista `PAINEL_EMAILS` em `folha/Codigo.gs`, conferindo o token com a Google. Atualiza-se de minuto a minuto e quando se volta à página. O ID de cliente OAuth vai em `PAINEL_CLIENT_ID`, nos dois ficheiros; enquanto estiver vazio, ninguém entra. O painel antigo continua a funcionar até o novo estar ligado. Na secção da loja, a lista de espera mostra os terços a fazer por cor e quem pediu o quê.
- Pagela impressa: `loja/pagela-a6-frente-e-verso.pdf`, um só cartão A6 frente e verso (mistérios / como rezar), que segue com o terço. Fonte em `loja/pagela-a6.src.html` (Rita e Bernardo, 13-12-2026).
- Ficheiro para a gráfica: `loja/pagela-a6-grafica-com-sangria.pdf`, 111 x 154 mm (o A6 de 105 x 148 mm com 3 mm de sangria a toda a volta, sem marcas de corte, cores em RGB). Gera-se da mesma fonte, com `?sangria` no fim do endereço.
- Pagela do email: `pagela-como-rezar-o-terco.pdf` (4 páginas A5: as duas faces da pagela impressa, as orações em português e as orações em latim), anexada ao email de confirmação a partir do ramo `main`. Fonte em `loja/pagela.src.html`.
- Os dois PDFs geram-se com o Chrome: `--headless --no-pdf-header-footer --print-to-pdf=<pdf> file://<fonte>`.
- As pagelas e a página do site levam só os três grupos de mistérios, sem os luminosos: gozosos à segunda e quinta, dolorosos à terça e sexta, gloriosos à quarta, sábado e domingo (Rita e Bernardo, 13-12-2026).
- As três Ave-Marias do fim rezam-se pela fé, pela esperança e pela caridade (Bernardo, 13-12-2026). A imagem `img/como-rezar.jpg` do site foi emendada no mesmo dia: a frase antiga tapou-se com a textura do fundo e escreveu-se a nova por cima, em EB Garamond.
- Envios (Rita, 14-12-2026), em quatro passos:
  1. Exporta-se a folha Encomendas e corre-se `envios/ctt.py`: faz o Excel do Correio Registado Nacional dos CTT com as encomendas pagas e por enviar. Carrega-se em ctt.pt (Criar Envio de Correio Registado Nacional > quantidade, 50 g, Bens > Continuar > Continuar, sem serviços adicionais > Carregar ficheiro > Concluir). Vai o email da cliente e não o telemóvel: com o telemóvel, os CTT cobram o aviso por SMS (cerca de 1 €). Os CTT recusam códigos postais que não existem. A 14-12 duas clientes tinham algarismos trocados (7490-049 em vez de 7490-094, 2290-434 em vez de 2260-434): confirma-se o código postal no site dos CTT e corrige-se.
  2. `envios/gerar.py --etiquetas` faz as etiquetas, quatro por A4, de 138 × 95 mm para envelope A6, com o remetente em cima à esquerda e o destinatário em baixo à direita. `--cartas` faz as cartinhas, quatro por A4, com o primeiro nome, o terço da encomenda e a lista de verificação antes delas. As páginas têm dados pessoais e gravam-se fora do repositório.
  3. Na loja CTT mostra-se o email dos CTT com os códigos RU: o balcão lê-os e cola o registo em cada envelope.
  4. No painel carrega-se «Já foi enviado» em cada encomenda, com o código RU, e o cliente recebe o email.
- Oficina: `oficina/como-fazer-um-terco.pdf`, o tutorial ilustrado para as meninas (os nós, a dezena de bolso e o terço, da cruz para cima; 59 contas: 6 de Pai-Nosso e 53 de Ave-Maria). Não está ligado a partir da loja. Gera-se com `python3 oficina/construir_tutorial.py` e imprime-se para PDF com o Chrome.

## Decisões (24-10-2026)
- Preços com portes incluídos: terço 12 €, dezena de bolso 7 €. Modelos: Rosa de Lisieux, Manto de Maria, Carmelo, Arco-íris.
- Personalizado (15 € terço, 9 € dezena) não é stock: entra como pedido personalizado por mensagem.
- Prazo: em stock, 5 a 8 dias úteis. Esgotado: pede-se por mensagem.
- Stock por modelo e formato (terço e dezena), começa a zero; as meninas juntam no painel o que fazem.
- Os terços não são benzidos; cada um leva a pagela de como rezar o terço.
- Encomendas fechadas ("disponíveis em breve") até se abrir no código (ABERTAS=false em loja/index.src.html).
- Quem faz ganha 1 € por terço e 50 cêntimos por dezena (decidido a 25-10-2026). Regista-se no painel quem fez cada peça; a página A pagar faz a conta, e o pagamento entra nos custos no dia em que se paga.
- Emails ao cliente: confirmação com a pagela; aviso de envio com o pedido de opinião. As opiniões só aparecem na loja depois de aprovadas no painel.

## Decisões (13-12-2026, Rita e Bernardo)
- O PDF «Como rezar o terço» (o mesmo que segue com as encomendas) pede-se no site em troca do email, no fim da secção «Como rezar o terço». O objetivo é ter sempre gente interessada nos terços: o email que leva o PDF fala dos terços e tem um botão que põe a pessoa na lista de espera com um toque, em «Qualquer cor». Os pedidos ficam na folha «Pedidos do PDF».
- Todos os formulários que pedem dados (PDF, lista de espera, pedido personalizado) têm a caixa em que a pessoa autoriza o tratamento dos dados (RGPD), obrigatória e por marcar. A lista de espera guarda a data do consentimento. Ainda não há página de política de privacidade.
- O botão do email abre o site (seterosas.pt/?lista=<n.º do pedido>&t=<assinatura>), e é o site que pede a entrada na lista: abrir o link, só por si, não põe ninguém na lista (há programas de email que abrem os links sozinhos). O email não vai no endereço, e a assinatura é feita com um segredo do script. Não é uma página do Apps Script porque essas dão «não é possível abrir o ficheiro» a quem tem várias contas Google abertas no browser (visto a 13-12-2026).
- O servidor publica-se com o clasp, com a conta rita@azimutetotal.pt: numa pasta com o `.clasp.json` do projeto «Sete Rosas», `clasp push -f` e depois `clasp deploy -i <ID da implementação>`, sempre no mesmo ID (o de `APP_URL`), para o endereço não mudar. O ficheiro lá chama-se `Código.js`.
- O envio do PDF pára quando sobram menos de 20 emails na quota diária da Google, para não faltarem os emails das encomendas.
- Trocas e devoluções, nas Perguntas do site: 14 dias para desistir a contar da receção, mais 14 para enviar o terço; o envio de volta é por conta do cliente (a lei só o permite porque o site o diz antes da compra, artigo 13.º, n.º 2, do Decreto-Lei n.º 24/2014); devolve-se tudo o que foi pago, portes de ida incluídos, em 14 dias, pelo mesmo meio (artigo 12.º); os pedidos personalizados não têm devolução (artigo 17.º, n.º 1, alínea c). Com defeito, arranja-se ou troca-se sem custos para o cliente.
- No arco-íris, o site avisa que as cores variam de terço para terço, consoante as contas disponíveis.
- A loja vende por cor com uma fotografia de exemplo: no painel, ao pôr um terço na loja diz-se quantos iguais há, e entram todos com a mesma fotografia. No site aparecem num só cartão, com quantos restam e os botões − e + para levar mais do que um. Um terço fotografado sozinho continua a ter o seu cartão. As fotografias do site passaram a ser as dos terços com as cruzes novas.
- Os dados de envio pedem-se no site, antes do pagamento: nome, telemóvel, email, morada, código postal e localidade, com a caixa do consentimento. O código postal é obrigatório e tem de ter o formato 0000-000, no site e no servidor; sem isso a compra não avança. Seguem para a Stripe com a sessão e voltam para a folha Encomendas quando o pagamento é confirmado. No painel, cada encomenda mostra estes dados, e o botão «Já foi enviado» manda ao cliente o email de que o terço seguiu.
- Já não se promete o envio em 24 horas: diz-se só que chega em até 5 dias úteis.
- Com o terço segue a pagela impressa (mistérios e como se reza); por email seguem as orações em PDF.
- Com a pré-venda fechada, o site mostra os terços que há, por cor, para quem quiser pôr-se na lista de espera.
- Na lista de espera diz-se quantos terços se quer de cada cor, numa tabela (uma linha por cor, com − e +, até 10 de cada, e o total no fim); a lista aparece sempre que há uma cor esgotada, e não só a quem toca nela, no formulário do site e no botão do email do PDF, que também tem «Qualquer cor». Na folha «Lista de espera» fica uma linha por cor, com a coluna Quantidade; quem volta a pedir a mesma cor fica com a quantidade nova. O painel mostra, por cor, quantos terços e quantas pessoas, e o aviso da fornada nova sai num só email por pessoa, com tudo o que pediu (Rita, 13-12-2026).
- O terço das cores do arco-íris chama-se «Arco da Aliança» (o arco-íris é o sinal da aliança de Deus com Noé, Génesis 9,13) em tudo o que o cliente lê: site, página de pagamento e emails. Na folha, no stock e no painel a cor continua escrita «Arco-íris», para não partir os dados que já existem (Rita e Bernardo, 13-12-2026).
- O Arco da Aliança é um só terço à venda, com um único stock: as duas fotografias são exemplos de como as contas variam, e o cliente não escolhe entre elas. No site aparecem lado a lado no mesmo cartão. A regra é geral: os terços postos em lote juntam-se por cor, e fotografias diferentes da mesma cor são exemplos (Rita, 13-12-2026).
- Ao cliente diz-se «fornada» e não «pré-venda», porque os terços já estão feitos quando se põem à venda: «Fornada à venda», «Fornada esgotada», «A próxima fornada sai em breve», e o email «saiu uma fornada nova». No painel e no código continua a dizer-se pré-venda (Rita, 13-12-2026).
- Faturação manual (Rita, 13-12-2026): a fatura não é automática. Na compra pergunta-se «Quero fatura com contribuinte»; quem marca dá o NIF (9 algarismos) e, se quiser, o nome na fatura. Ficam na encomenda (colunas NIF e Nome na fatura), aparecem no painel e no email que a Rita recebe, e é ela que emite a fatura, à mão. Quem não pede fica como consumidor final.

## Por fazer
- Números de MB WAY e WhatsApp; atividade e faturas (falar com o contabilista).
- Criar o info@seterosas.pt (Rita, 13-12-2026), em vez do 7rosas@gmail.com que nunca chegou a existir: o DNS do domínio está no Cloudflare, sem email nenhum; liga-se o reencaminhamento de email do Cloudflare (gratuito) para a caixa da Rita, e cria-se uma conta Google com esse endereço («Usar o meu endereço de email atual»). Essa conta entra na lista do painel (`PAINEL_EMAILS` em `folha/Codigo.gs`), e é a que a Rita e as meninas usam no computador. Enviar como info@ pede uma caixa a sério (Google Workspace, cerca de 7 € por mês); para receber e entrar no painel não é preciso. Falta a Rita entrar no Cloudflare. Depois, passar para lá a folha e a app, e o domínio para titular próprio.
- Limpar os repetidos da lista de espera: a 13-12-2026 havia 110 linhas e 46 pedidos reais (o site guardava mas dizia «Não conseguimos guardar», e as pessoas tentavam outra vez). Juntar numa linha por pessoa e cor, com quantidade 1, e tirar o teste rita+teste. A Rita decidiu deixar para depois.

## Transferência e devoluções (13-12-2026, Rita)

- Quem compra escolhe entre MB WAY (Stripe da Azimute) e transferência para a conta da Azimute (`METODOS` em `folha/Codigo.gs`). O MB WAY voltou na noite de 13-12-2026, depois de o João pôr o TOP Club e o TOP Biz a ignorar os pagamentos com a marca `sete_rosas`; o teste da Rita com MB WAY não abriu acesso nenhum, e foi devolvido. Uma página antiga, sem a escolha, compra por transferência.
- Cada reserva gera logo o número da encomenda, que vai no descritivo e no assunto do email. O comprovativo manda-se em resposta a esse email, porque a conta de quem paga pode estar noutro nome. A vigia procura-o no Gmail da Rita e avisa-a.
- Nada se cancela sozinho: às 24 horas a Rita recebe um email, e só ela cancela, no botão «Cancelar a encomenda» do painel.
- Uma devolução: o dinheiro só se devolve quando o terço chega de volta. Nesse dia, o terço volta a contar no stock: na folha Peças, o estado volta a «Disponível» e limpam-se a sessão e a encomenda.
