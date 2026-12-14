# SubstituiJá — PWA (frontend)

PWA em HTML/CSS/JavaScript puro (sem build) que consome a API do SubstituiJá.

**Telas:** vagas (busca pública), detalhe da vaga, login, cadastro (empresa/profissional), painel da empresa,
nova/editar vaga, gerenciar vaga (convites, concluir, cancelar, avaliar), plano/assinatura, convites do profissional, perfil.

**Operações:** cadastro (contas, vagas, convites, avaliações), atualização (vaga, perfil, plano) e remoção (vagas).

**PWA:** `manifest.json` + `sw.js` (cache offline do app) + ícones em `icons/` + HTTPS da Vercel.

## Configurar a API

Edite `config.js` e troque `PRODUCAO` pela URL do seu backend na Vercel (terminando em `/api`):

```js
const PRODUCAO = "https://SEU-BACKEND.vercel.app/api";
```

Em `localhost` ele usa `http://localhost:3000/api` automaticamente.

## Rodar localmente

```bash
npx serve .          # ou: python3 -m http.server 5000
```

Suba também o backend (`npm run dev` na pasta da API).

## Publicar na Vercel

1. Suba esta pasta para um repositório no GitHub (o repo do **frontend**).
2. Em https://vercel.com: **Add New → Project** → importe o repositório.
3. *Framework Preset*: **Other** (sem build command e sem output directory). **Deploy**.
4. Abra no celular e use **Adicionar à tela inicial** / **Instalar app**.
   Para validar: Chrome → F12 → aba **Lighthouse** → categoria *Progressive Web App*.

> Se alterar arquivos do front, aumente `VERSAO` em `sw.js` para os usuários receberem a atualização. :)
