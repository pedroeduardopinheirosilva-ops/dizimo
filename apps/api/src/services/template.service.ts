const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
               'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

export interface TemplateVars {
  nome:        string;
  mes:         string; // 'Março'
  ano:         string; // '2026'
  paroquia:    string;
  valor:       string; // 'R$ 150,00'
  vencimento:  string; // '10/03/2026'
  pix_payload: string;
  padre:       string;
}

export function buildVars(params: {
  nomeField:     string;
  referenciaMes: string; // 'YYYY-MM'
  diaVencimento: number;
  paroquiaNome:  string;
  valorBruto:    number;
  pixPayload:    string;
  padreNome:     string;
}): TemplateVars {
  const [anoStr, mesStr] = params.referenciaMes.split('-');
  const mesIdx = parseInt(mesStr, 10) - 1;
  const mesNome = MESES[mesIdx] ?? mesStr;

  return {
    nome:        params.nomeField,
    mes:         mesNome,
    ano:         anoStr,
    paroquia:    params.paroquiaNome,
    valor:       params.valorBruto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
    vencimento:  `${String(params.diaVencimento).padStart(2,'0')}/${mesStr}/${anoStr}`,
    pix_payload: params.pixPayload,
    padre:       params.padreNome || 'Pároco',
  };
}

export function render(template: string, vars: TemplateVars): string {
  return template
    .replace(/\{nome\}/g,        vars.nome)
    .replace(/\{mes\}/g,         vars.mes)
    .replace(/\{ano\}/g,         vars.ano)
    .replace(/\{paroquia\}/g,    vars.paroquia)
    .replace(/\{valor\}/g,       vars.valor)
    .replace(/\{vencimento\}/g,  vars.vencimento)
    .replace(/\{pix_payload\}/g, vars.pix_payload)
    .replace(/\{padre\}/g,       vars.padre);
}
