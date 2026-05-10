# DizimoFácil — Documentação de Integrações

> Última atualização: 2026-03-23

---

## Sumário

1. [WhatsApp — Meta Cloud API (principal)](#1-whatsapp--meta-cloud-api-principal)
2. [WhatsApp — Evolution API (fallback)](#2-whatsapp--evolution-api-fallback)
3. [E-mail — Gmail SMTP](#3-e-mail--gmail-smtp)
4. [PIX — Geração local (padrão EMV)](#4-pix--geração-local-padrão-emv)
5. [PIX — Sicoob API (integração bancária)](#5-pix--sicoob-api-integração-bancária)
6. [Repasse automático por evento](#6-repasse-automático-por-evento)
7. [Fila de disparos (BullMQ)](#7-fila-de-disparos-bullmq)
8. [Variáveis de ambiente](#8-variáveis-de-ambiente)

---

## 1. WhatsApp — Meta Cloud API (principal)

**Arquivo:** `apps/api/src/services/whatsapp.meta.service.ts`

### Por que Meta Cloud API?

A Meta Cloud API é a forma oficial e gratuita de enviar mensagens pelo WhatsApp Business. Ela **não sofre bloqueio por IP de datacenter** (problema que ocorre com a Evolution API em servidores Hetzner/DigitalOcean), pois o envio é feito diretamente pela infraestrutura da Meta.

**Limite gratuito:** 1.000 conversas/mês por número de telefone.

### Como funciona

```
[Sistema] → POST graph.facebook.com/v19.0/{phoneNumberId}/messages → [WhatsApp do fiel]
```

Para imagens (QR Code PIX), o fluxo é:

```
[Sistema] → Upload PNG → graph.facebook.com/v19.0/{phoneNumberId}/media → media_id
           → POST /messages com { type: "image", image: { id: media_id } }
```

### Configuração

1. Acesse [developers.facebook.com](https://developers.facebook.com)
2. Crie um app → adicione o produto **WhatsApp**
3. Vá em **WhatsApp > API Setup** e copie:
   - `Phone Number ID`
   - `Temporary Access Token` (ou gere um token permanente via System User)
4. Configure no servidor:

```bash
META_WA_TOKEN=EAAxxxxxxxxxxxxxxx
META_WA_PHONE_NUMBER_ID=123456789012345
```

5. Reinicie a API: `pm2 restart dizimo-api --update-env`

### Detecção automática

O sistema verifica se as variáveis estão configuradas via `metaWhatsappReady()`. Se não estiverem, cai automaticamente para a Evolution API (fallback).

```typescript
// disparo.queue.ts
if (metaWhatsappReady()) {
  await metaEnviarTexto(telefone, texto);
  await metaEnviarImagem(telefone, qrcode_base64, legenda);
} else {
  await enviarTexto(telefone, texto);   // Evolution API
  await enviarImagem(telefone, qrcode_base64, legenda);
}
```

### Formatação de número

Todos os números são convertidos para E.164 automaticamente:

- `11999999999` → `5511999999999`
- `5511999999999` → `5511999999999` (já no formato correto)

---

## 2. WhatsApp — Evolution API (fallback)

**Arquivo:** `apps/api/src/services/whatsapp.service.ts`

### Uso

Utilizada apenas quando `META_WA_TOKEN` ou `META_WA_PHONE_NUMBER_ID` não estão configurados. Requer uma instância própria do Evolution API rodando.

### Limitação conhecida

Servidores em data centers (Hetzner Frankfurt, DigitalOcean, AWS EC2, etc.) têm o IP bloqueado pelo WhatsApp na camada de protocolo. O erro retornado é `405 - Connection Failure`. **Use sempre a Meta Cloud API em produção.**

### Variáveis

```bash
EVOLUTION_URL=http://188.40.110.170:8450
EVOLUTION_API_KEY=sua-chave-aqui
EVOLUTION_INSTANCE=paroquia-demo
```

---

## 3. E-mail — Gmail SMTP

**Arquivo:** `apps/api/src/services/email.service.ts`

### Implementação

Usa `nodemailer` com suporte a SMTP configurável. Padrão: Gmail na porta 587 (STARTTLS).

### O que é enviado

Cada e-mail de cobrança contém:
- **Assunto:** conforme template da paróquia (ex: `Dízimo {mes}/{ano} — {paroquia}`)
- **Corpo HTML:** template personalizado com variáveis preenchidas
- **QR Code PIX:** embutido diretamente no HTML via `cid:qrcode@dizimofacil` **e** como anexo `.png`

```html
<!-- Adicionado automaticamente ao final do corpo -->
<img src="cid:qrcode@dizimofacil" alt="QR Code PIX" style="width:200px;height:200px"/>
```

### Configuração Gmail

O Gmail exige **Senha de App** quando a conta tem autenticação de dois fatores ativa (recomendado).

**Passos:**
1. Acesse [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
2. Crie uma senha de app para "DizimoFácil"
3. Configure no servidor:

```bash
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seuemail@gmail.com
SMTP_PASS=xxxx xxxx xxxx xxxx   # senha de app (16 chars, sem espaços)
```

### Outros provedores SMTP

O sistema suporta qualquer provedor SMTP padrão:

| Provedor       | Host                  | Porta | SECURE |
|----------------|-----------------------|-------|--------|
| Gmail          | smtp.gmail.com        | 587   | false  |
| Outlook/Hotmail| smtp.office365.com    | 587   | false  |
| Zoho Mail      | smtp.zoho.com         | 587   | false  |
| SendGrid       | smtp.sendgrid.net     | 587   | false  |
| Brevo (Sendinblue) | smtp-relay.brevo.com | 587 | false |

---

## 4. PIX — Geração local (padrão EMV)

**Arquivo:** `apps/api/src/services/pix.service.ts`

### Como funciona

O sistema gera QR Codes PIX **sem depender de API bancária**, seguindo o padrão EMV QR Code definido pelo Banco Central do Brasil.

**Fluxo:**
1. Monta o payload EMV com os campos obrigatórios
2. Calcula o CRC-16/CCITT-FALSE
3. Gera o QR Code como PNG via biblioteca `qrcode`

### Estrutura do payload EMV

| Campo TLV | ID   | Conteúdo                            |
|-----------|------|-------------------------------------|
| Payload Format Indicator | `00` | `01` |
| Merchant Account Info    | `26` | GUI + chave PIX + descrição |
| GUI PIX                  | `00` | `BR.GOV.BCB.PIX` |
| Chave PIX                | `01` | CPF, CNPJ, e-mail, telefone ou aleatória |
| Merchant Category Code   | `52` | `0000` |
| Transaction Currency     | `53` | `986` (BRL) |
| Transaction Amount       | `54` | valor com 2 casas decimais |
| Country Code             | `58` | `BR` |
| Merchant Name            | `59` | Nome da paróquia (máx 25 chars) |
| Merchant City            | `60` | Cidade (máx 15 chars) |
| Additional Data          | `62` | TXID do campo `05` |
| CRC16                    | `63` | 4 chars hexadecimais |

### TXID

Formato gerado automaticamente: `DZM{fielId:06d}{AAAAMM}`

Exemplo: fiel ID 42, mês 2026-03 → `DZM000042202603` (15 chars)

### Geração de QR Code

- **Nível de correção de erros:** M (15%)
- **Escala:** 8px por módulo
- **Margem:** 2 módulos
- **Saída:** PNG base64 + data URL (`data:image/png;base64,...`)

---

## 5. PIX — Sicoob API (integração bancária)

**Arquivo:** `apps/api/src/services/sicoob.service.ts`

### Visão geral

Integração com a API PIX do Sicoob (cooperativa de crédito) para:
- **Criação de cobranças** registradas no sistema bancário (com QR Code oficial)
- **Consulta de status** de pagamentos
- **Iniciação de transferências** PIX (repasse para paróquias)
- **Registro de webhooks** para receber notificações de pagamento

### Autenticação — mTLS + OAuth2

O Sicoob exige autenticação via certificado digital **e-CNPJ A1 ICP-Brasil** (mútua TLS):

```
[API] → TLS com certificado .p12 → [Sicoob Auth Server]
       → OAuth2 client_credentials → access_token
       → Bearer {token} nas requisições
```

**Certificado atual:** e-CNPJ A1 ICP-Brasil — válido até **19/03/2027**

O certificado `.p12` fica em `/opt/dizimofacil/certs/sicoob.p12` no servidor.

### Modo de operação

O serviço detecta automaticamente se está configurado:

```typescript
sicoob.isReady()
// true  → usa API Sicoob (cobranças registradas + QR Code oficial)
// false → gera PIX localmente (sem registro bancário)
```

**Modo local** é o padrão quando o certificado não está disponível ou as variáveis não estão configuradas.

### Endpoints utilizados

| Método | Endpoint                          | Uso                              |
|--------|-----------------------------------|----------------------------------|
| `PUT`  | `/cob/{txid}`                     | Criar/atualizar cobrança PIX     |
| `GET`  | `/cob/{txid}`                     | Consultar status da cobrança     |
| `GET`  | `/loc/{locId}/qrcode`             | Obter QR Code oficial            |
| `PUT`  | `/webhook/{chavePix}`             | Registrar URL de webhook         |
| `POST` | `/pix-iniciacao/api/v1/pix`       | Iniciar transferência PIX (repasse) |

### Variáveis

```bash
SICOOB_TOKEN_URL=https://auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token
SICOOB_API_URL=https://api.sicoob.com.br/pix/api/v2
SICOOB_CLIENT_ID=seu-client-id
SICOOB_PIX_KEY=chave-pix-da-plataforma
SICOOB_CERT_PATH=/opt/dizimofacil/certs/sicoob.p12
SICOOB_CERT_PASSWORD=senha-do-certificado
```

### Cache de token

O access_token é cacheado em memória e renovado automaticamente 60 segundos antes do vencimento (`expires_in - 60`).

---

## 6. Repasse automático por evento

**Arquivo:** `apps/api/src/routes/webhooks/sicoob.ts`

### Fluxo completo

```
Fiel paga QR Code PIX
        ↓
Sicoob → POST /webhooks/sicoob  (txid + valor + e2eid)
        ↓
Sistema responde 200 imediatamente (SLA: 5s)
        ↓
processarPagamento() em background:
  1. Busca cobrança pelo txid
  2. Marca cobrança como "pago" (status, pago_em, pix_e2eid)
  3. Calcula: valor_bruto - valor_taxa = valor_liquido
  4. Tenta repasse via Sicoob pix-iniciacao
     → sucesso: registra repasse com status "pago"
     → falha:   registra repasse com status "pendente" (repasse manual)
```

### Tabela de repasses

Cada pagamento gera um registro em `repasses`:

```sql
INSERT INTO repasses (
  paroquia_id, cobranca_id, tipo,       -- 'evento' (por pagamento individual)
  periodo_inicio, periodo_fim,           -- data do pagamento
  total_bruto, total_taxa, total_liquido,
  qtd_pagamentos,                        -- sempre 1 (por evento)
  sicoob_e2eid, pix_txid_repasse,
  status,                                -- 'pago' ou 'pendente'
  pago_em, erro
)
```

### Idempotência

O webhook verifica `cob.status === 'pago'` antes de processar. Notificações duplicadas do Sicoob são ignoradas com log `"já processado"`.

A inserção em `repasses` usa `ON CONFLICT DO NOTHING` para garantir que pagamentos duplos não gerem dois repasses.

### Endpoints de gestão

| Método | Endpoint                          | Uso                                        |
|--------|-----------------------------------|--------------------------------------------|
| `POST` | `/webhooks/sicoob`                | Receber notificações (chamado pelo Sicoob) |
| `POST` | `/webhooks/sicoob/registrar`      | Registrar URL no Sicoob (executar 1x)      |
| `POST` | `/webhooks/sicoob/simular`        | Simular pagamento (testes)                 |

**Registrar webhook** (executar uma vez após configurar o ambiente):

```bash
curl -X POST http://188.40.110.170:8451/webhooks/sicoob/registrar
```

**Simular pagamento** (para testes sem QR Code real):

```bash
curl -X POST http://188.40.110.170:8451/webhooks/sicoob/simular \
  -H "Content-Type: application/json" \
  -d '{"txid": "DZM000001202603", "valor": 150.00}'
```

---

## 7. Fila de disparos (BullMQ)

**Arquivo:** `apps/api/src/queues/disparo.queue.ts`

### Configuração da fila

```typescript
// Throttle: máx 50 mensagens por hora
limiter: { max: 50, duration: 3_600_000 }

// Concorrência: 1 envio por vez (padrão humano)
concurrency: 1

// Retry automático: 3 tentativas com backoff exponencial (1min base)
attempts: 3
backoff: { type: 'exponential', delay: 60_000 }
```

### Dados de cada job

```typescript
interface DisparoJob {
  cobranca_id:            number;
  fiel_nome:              string;
  fiel_cpf:               string;
  telefone:               string;
  email:                  string | null;
  valor_bruto:            number;
  dia_vencimento:         number;
  referencia_mes:         string;    // ex: "2026-03"
  pix_payload:            string;    // copia e cola
  pix_qrcode:             string;    // PNG base64
  paroquia_nome:          string;
  paroquia_id:            number;
  padre_nome:             string;
  template_whatsapp:      string;
  template_email_assunto: string;
  template_email_corpo:   string;
  canais:                 ('whatsapp' | 'email')[];
}
```

### Sequência de envio por job

1. Renderiza template WhatsApp com variáveis do fiel
2. Envia texto (Meta API ou Evolution API)
3. Aguarda 2–3 segundos (anti-spam)
4. Envia imagem do QR Code
5. Registra resultado em `envios` (canal, status, erro)
6. Renderiza template e-mail (assunto + corpo HTML)
7. Envia e-mail com QR Code embutido e em anexo
8. Registra resultado em `envios`
9. Se ambos falharam → lança exceção → retry automático

### Status de envio

Registrado na tabela `envios`:

| Status    | Significado                            |
|-----------|----------------------------------------|
| `enviado` | Entregue com sucesso à API             |
| `falhou`  | Erro após 3 tentativas — coluna `erro` contém a mensagem |

---

## 8. Variáveis de ambiente

Arquivo: `/opt/dizimofacil/.env` no servidor.

```bash
# ── Banco de dados ────────────────────────────────────────────────────────────
DATABASE_URL=postgresql://dizimo:senha@localhost:5432/dizimofacil

# ── Redis (fila BullMQ) ───────────────────────────────────────────────────────
REDIS_URL=redis://localhost:6379

# ── JWT ──────────────────────────────────────────────────────────────────────
JWT_SECRET=string-aleatoria-longa-e-segura

# ── API e Web ─────────────────────────────────────────────────────────────────
PORT=3301
WEB_URL=http://188.40.110.170:8452
API_URL=http://188.40.110.170:8451
NEXT_PUBLIC_API_URL=http://188.40.110.170:8451

# ── WhatsApp — Meta Cloud API (principal) ────────────────────────────────────
META_WA_TOKEN=EAAxxxxxxxxxxxxxxx
META_WA_PHONE_NUMBER_ID=123456789012345

# ── WhatsApp — Evolution API (fallback) ──────────────────────────────────────
EVOLUTION_URL=http://188.40.110.170:8450
EVOLUTION_API_KEY=sua-chave-aqui
EVOLUTION_INSTANCE=paroquia-demo

# ── E-mail SMTP ───────────────────────────────────────────────────────────────
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seuemail@gmail.com
SMTP_PASS=xxxx-xxxx-xxxx-xxxx   # senha de app Google (sem espaços)

# ── Sicoob PIX ────────────────────────────────────────────────────────────────
SICOOB_TOKEN_URL=https://auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token
SICOOB_API_URL=https://api.sicoob.com.br/pix/api/v2
SICOOB_CLIENT_ID=seu-client-id
SICOOB_PIX_KEY=chave-pix-da-plataforma
SICOOB_CERT_PATH=/opt/dizimofacil/certs/sicoob.p12
SICOOB_CERT_PASSWORD=senha-do-certificado

# ── PIX — plataforma ─────────────────────────────────────────────────────────
PLATAFORMA_CHAVE_PIX=cnpj-ou-email-da-plataforma
```

---

## Diagrama geral de fluxo

```
┌─────────────┐
│  Secretaria │
│  (paróquia) │
└──────┬──────┘
       │ Dispara mês
       ▼
┌─────────────────────────────────────────────┐
│              API (Fastify)                  │
│                                             │
│  POST /paroquia/disparos/enviar             │
│    → Gera QR Code PIX (local ou Sicoob)     │
│    → Salva cobrança no banco                │
│    → Enfileira job no BullMQ                │
└─────────────────┬───────────────────────────┘
                  │
       ┌──────────▼──────────┐
       │  Worker BullMQ      │  concurrency=1, throttle=50/h
       │                     │
       │  ┌──────────────┐   │
       │  │  WhatsApp    │   │  Meta Cloud API (principal)
       │  │  • texto     │   │  Evolution API  (fallback)
       │  │  • QR Code   │   │
       │  └──────────────┘   │
       │  ┌──────────────┐   │
       │  │  E-mail      │   │  Gmail SMTP (nodemailer)
       │  │  • HTML      │   │  QR Code embutido + anexo
       │  │  • QR Code   │   │
       │  └──────────────┘   │
       └─────────────────────┘
                  │
       ┌──────────▼──────────┐
       │  Fiel paga o QR     │
       │  Code pelo app do   │
       │  banco              │
       └──────────┬──────────┘
                  │ POST /webhooks/sicoob
       ┌──────────▼──────────┐
       │  Webhook Handler    │
       │  • Marca pago       │
       │  • Calcula taxa     │
       │  • Repasse PIX      │  Sicoob pix-iniciacao
       │  • Salva repasse    │
       └─────────────────────┘
```
