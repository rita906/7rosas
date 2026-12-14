# Ficheiro para o Correio Registado Nacional dos CTT, em lote (Rita, 14-12-2026).
# Em ctt.pt: Criar Envio de Correio Registado Nacional > quantidade, peso, Bens > Continuar > Continuar >
# Carregar ficheiro. As colunas A a AE seguem as «Instruções de preenchimento» dos CTT; tudo como texto.
#
# Uso: python envios/ctt.py <encomendas.json> <saida.xlsx>   (precisa de openpyxl)
# O JSON é o mesmo do gerar.py, com o email. O telemóvel do destinatário só vai quando não há email:
# com ele, os CTT cobram o aviso por SMS (cerca de 1 €; Rita, 14-12-2026).
# O JSON é o mesmo do gerar.py, com o email. O xlsx tem dados pessoais: grava-se fora do repositório.
import sys, json, re
from openpyxl import Workbook

REMETENTE = {
    'nome': 'Sete Rosas - Azimute Total, Lda.', 'nif': '517415151',
    'morada1': 'Av. D. José Alves Correia da Silva, 282, 5.º A', 'morada2': '',
    'cp': '2495-402', 'localidade': 'Fátima', 'email': 'rita@azimutetotal.pt', 'telemovel': '917935664',
}
CAB = ['Nome Remetente', 'NIF Remetente', 'Morada do Remetente linha 1', 'Morada do Remetente linha 2',
       'Código Postal Remetente', 'Localidade do Remetente', 'Endereço Email do Remetente',
       'Indicativo do Telemóvel do Remetente', 'Número de Telemóvel do Remetente',
       'Indicativo do Telefone do Remetente', 'Número de Telefone do Remetente',
       'Indicativo do FAX do Remetente', 'Número de FAX do Remetente',
       'Nome do Destinatário', 'NIF Destinatário', 'Referência',
       'Morada do Destinatário linha 1', 'Morada do Destinatário linha 2',
       'Código Postal Destinatário', 'Localidade do Destinatário', 'Endereço Email Destinatário',
       'Indicativo do Telemóvel do Destinatário', 'Número de Telemóvel do Destinatário',
       'Indicativo do Telefone do Destinatário', 'Número de Telefone do Destinatário',
       'Indicativo do FAX do Destinatário', 'Número de FAX do Destinatário',
       'Valor do Seguro/Valor Declarado €', 'Cobrança €', 'Tipo de Reembolso', 'Nº IBAN']

PEQ = {'da', 'de', 'do', 'das', 'dos', 'e'}
def nome(n):
    return ' '.join(p if p.lower() in PEQ and i else p[:1].upper() + p[1:] for i, p in enumerate(str(n).split()))[:50]

def morada(m):
    m = re.sub(r'\s+', ' ', str(m)).strip().rstrip(',')
    k = re.search(r',?\s*(\d{4}-\d{3})\s+([^0-9]+)$', m)
    rua = m[:k.start()].strip().rstrip(',').replace(',,', ',')
    rua = re.sub(r',?\s*' + k.group(1) + r'\s+[^,]*$', '', rua).strip().rstrip(',')
    l1, l2 = rua, ''
    if len(rua) > 50:  # parte numa vírgula para caber nas duas linhas de 50
        corte = rua.rfind(',', 0, 50)
        corte = corte if corte > 0 else rua.rfind(' ', 0, 50)
        l1, l2 = rua[:corte].strip(), rua[corte + 1:].strip().lstrip(',').strip()
    return l1[:50], l2[:50], k.group(1), k.group(2).strip()[:50]

def telemovel(t):
    d = re.sub(r'\D', '', str(t))
    return d[3:] if d.startswith('351') and len(d) == 12 else d

enc = json.load(open(sys.argv[1], encoding='utf-8'))
lista = sorted([o for o in enc if o['pago'] and not o['enviado'] and not str(o.get('nota', '')).startswith('Cancelada')],
               key=lambda o: float(o['numero']))
wb = Workbook(); ws = wb.active
ws.append(CAB)
r = REMETENTE
for o in lista:
    l1, l2, cp, loc = morada(o['morada'])
    ws.append([r['nome'], r['nif'], r['morada1'], r['morada2'], r['cp'], r['localidade'], r['email'],
               '+351', r['telemovel'], '', '', '', '',
               nome(o['nome']), '', f"Sete Rosas {int(float(o['numero']))}",
               l1, l2, cp, loc, o.get('email', ''), *(('', '') if '@' in str(o.get('email', '')) else ('+351', telemovel(o['tel']))),
               '', '', '', '', '', '', '', ''])
for row in ws.iter_rows():
    for c in row:
        c.number_format = '@'
        c.value = '' if c.value is None else str(c.value)
wb.save(sys.argv[2])
print(len(lista), 'envios')
for row in ws.iter_rows(min_row=2, values_only=True):
    print(row[15], '|', row[13], '|', row[16], '|', row[17], '|', row[18], row[19], '|', row[22])
