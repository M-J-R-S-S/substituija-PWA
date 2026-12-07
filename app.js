/* SubstituiJá PWA: SPA em JavaScript puro (sem build). Fala com a API em window.API_URL. */
(() => {
  "use strict";

  const API = window.API_URL;
  const CATEGORIAS = ["Eventos", "Culinária", "Tecnologia", "Design", "Saúde", "Admin", "Setor de Beleza", "Outro"];
  const $app = document.getElementById("app");
  const $menu = document.getElementById("menu");
  const $modal = document.getElementById("modal");
  const $aviso = document.getElementById("aviso");
  const $usuarioTopo = document.getElementById("usuarioTopo");

  // ---------- Sessão ----------
  const sessao = {
    get token() { return localStorage.getItem("token"); },
    get usuario() {
      try { return JSON.parse(localStorage.getItem("usuario") || "null"); } catch { return null; }
    },
    salvar(token, usuario) {
      localStorage.setItem("token", token);
      localStorage.setItem("usuario", JSON.stringify(usuario));
    },
    limpar() {
      localStorage.removeItem("token");
      localStorage.removeItem("usuario");
    },
  };
  const ehEmpresa = () => sessao.usuario?.tipo === "EMPRESA";
  const ehProfissional = () => sessao.usuario?.tipo === "PROFISSIONAL";

  // ---------- Utilitários ----------
  const esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const brl = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dataBR = (d) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "UTC" });
  const estrelas = (n) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
  const opcoes = (lista, atual) =>
    lista.map((c) => `<option value="${esc(c)}" ${c === atual ? "selected" : ""}>${esc(c)}</option>`).join("");
  const ROTULO_STATUS = {
    aberta: "Aberta", preenchida: "Preenchida", concluida: "Concluída", cancelada: "Cancelada",
    enviado: "Aguardando resposta", aceita: "Aceita", recusada: "Recusada", expirada: "Expirada",
  };
  const selo = (status) => `<span class="selo ${esc(status)}">${esc(ROTULO_STATUS[status] || status)}</span>`;

  let temporizadorAviso;
  function avisar(mensagem, erro = false) {
    $aviso.textContent = mensagem;
    $aviso.className = "aviso visivel" + (erro ? " erro" : "");
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(() => ($aviso.className = "aviso"), 3200);
  }

  async function api(caminho, { metodo = "GET", corpo } = {}) {
    const cabecalhos = { "Content-Type": "application/json" };
    if (sessao.token) cabecalhos.Authorization = `Bearer ${sessao.token}`;
    let resposta;
    try {
      resposta = await fetch(API + caminho, {
        method: metodo,
        headers: cabecalhos,
        body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      });
    } catch {
      throw new Error("Sem conexão com o servidor. Verifique sua internet e tente de novo.");
    }
    if (resposta.status === 204) return null;
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      if (resposta.status === 401 && sessao.token) {
        sessao.limpar();
        atualizarCasca();
        location.hash = "#/login";
      }
      throw new Error(dados.erro || `Erro ${resposta.status}`);
    }
    return dados;
  }

  /** Executa uma ação, mostra o erro como aviso e devolve undefined em caso de falha. */
  async function tentar(fn) {
    try { return await fn(); } catch (e) { avisar(e.message, true); }
  }

  function abrirModal(html) {
    $modal.innerHTML = html;
    if (!$modal.open) $modal.showModal();
    $modal.querySelectorAll("[data-fechar]").forEach((b) => b.addEventListener("click", () => $modal.close()));
  }

  function confirmar(texto, rotulo = "Confirmar") {
    return new Promise((resolve) => {
      abrirModal(`
        <h2>${esc(texto)}</h2>
        <div class="acoes">
          <button class="perigo" id="sim">${esc(rotulo)}</button>
          <button class="sec" data-fechar>Voltar</button>
        </div>`);
      $modal.querySelector("#sim").addEventListener("click", () => { $modal.close(); resolve(true); });
      $modal.addEventListener("close", () => resolve(false), { once: true });
    });
  }

  const dadosDoForm = (form) => Object.fromEntries(new FormData(form).entries());

  /** Envia um formulário com o botão desabilitado durante a requisição. */
  function aoEnviar(form, acao) {
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const botao = form.querySelector("button[type=submit]");
      if (botao) botao.disabled = true;
      await tentar(() => acao(dadosDoForm(form), form));
      if (botao) botao.disabled = false;
    });
  }

  // ---------- Casca (topo + menu) ----------
  function atualizarCasca() {
    const u = sessao.usuario;
    $usuarioTopo.textContent = u ? u.nome : "";
    const itens = [["#/", "🔎", "Vagas"]];
    if (!u) {
      itens.push(["#/login", "🔑", "Entrar"], ["#/cadastro", "✍️", "Cadastrar"]);
    } else if (u.tipo === "EMPRESA") {
      itens.push(["#/painel", "📋", "Minhas vagas"], ["#/assinatura", "💳", "Plano"], ["#/perfil", "🏢", "Perfil"]);
    } else {
      itens.push(["#/painel", "📨", "Convites"], ["#/perfil", "👤", "Perfil"]);
    }
    const atual = location.hash || "#/";
    $menu.innerHTML = itens
      .map(([href, ico, nome]) => `<a href="${href}" class="${atual === href ? "ativo" : ""}"><span class="ico">${ico}</span>${nome}</a>`)
      .join("");
  }

  // ---------- Telas públicas ----------
  async function telaVagas() {
    $app.innerHTML = `
      <h1>Vagas abertas</h1>
      <p class="sub">Substituições disponíveis agora.</p>
      <form class="busca" id="busca">
        <input name="busca" type="search" placeholder="Busque por função, descrição ou local" />
        <button type="submit">Buscar</button>
      </form>
      <div id="lista"><p class="carregando">Carregando…</p></div>`;

    const carregar = async (termo) => {
      const lista = await tentar(() => api(`/vagas?busca=${encodeURIComponent(termo)}`));
      const alvo = document.getElementById("lista");
      if (!lista) { alvo.innerHTML = `<p class="vazio">Não foi possível carregar as vagas.</p>`; return; }
      alvo.innerHTML = lista.length
        ? lista.map(cartaoVaga).join("")
        : `<p class="vazio">Nenhuma vaga aberta encontrada.</p>`;
    };
    document.getElementById("busca").addEventListener("submit", (ev) => {
      ev.preventDefault();
      carregar(new FormData(ev.target).get("busca").trim());
    });
    carregar("");
  }

  function cartaoVaga(v) {
    return `
      <a class="card" href="#/vaga/${v.id}" style="display:block;color:inherit;text-decoration:none">
        <div class="linha espaco"><h3>${esc(v.titulo)}</h3><span class="selo">${esc(v.categoria)}</span></div>
        <p class="meta">📅 ${dataBR(v.dataVaga)} às ${esc(v.horaInicio)} · ${v.duracaoHoras}h${v.endereco ? " · 📍 " + esc(v.endereco) : ""}</p>
        <p class="preco">${brl(v.valorTotal)} <span class="meta">(${brl(v.valorHora)}/h)</span></p>
      </a>`;
  }

  async function telaDetalheVaga(id) {
    $app.innerHTML = `<p class="carregando">Carregando…</p>`;
    const v = await tentar(() => api(`/vagas/${id}`));
    if (!v) { $app.innerHTML = `<p class="vazio">Vaga não encontrada.</p><a class="btn sec cheio" href="#/">Voltar</a>`; return; }
    const dona = ehEmpresa() && sessao.usuario.id === v.empresaId;
    $app.innerHTML = `
      <a href="#/" class="meta">← Voltar às vagas</a>
      <div class="card" style="margin-top:10px">
        <div class="linha espaco"><h1>${esc(v.titulo)}</h1>${selo(v.status)}</div>
        <p><span class="selo">${esc(v.categoria)}</span></p>
        ${v.descricao ? `<p>${esc(v.descricao)}</p>` : ""}
        <p class="meta">📅 ${dataBR(v.dataVaga)} às ${esc(v.horaInicio)} · ${v.duracaoHoras}h</p>
        ${v.endereco ? `<p class="meta">📍 ${esc(v.endereco)}</p>` : ""}
        <p class="preco">${brl(v.valorTotal)} <span class="meta">(${brl(v.valorHora)}/h)</span></p>
        ${dona ? `<div class="acoes"><a class="btn" href="#/gerenciar/${v.id}">Gerenciar vaga</a></div>` : ""}
      </div>
      ${!sessao.token ? `<div class="card"><p>Sou profissional e quero receber convites como este.</p><a class="btn cheio" href="#/cadastro">Criar minha conta</a></div>` : ""}`;
  }

  // ---------- Autenticação ----------
  function telaLogin() {
    $app.innerHTML = `
      <h1>Entrar</h1>
      <p class="sub">Acesse sua conta de empresa ou profissional.</p>
      <form id="formLogin" class="card">
        <label>Eu sou
          <select name="tipo"><option value="EMPRESA">Empresa</option><option value="PROFISSIONAL">Profissional</option></select>
        </label>
        <label>E-mail <input name="email" type="email" autocomplete="username" required /></label>
        <label>Senha <input name="senha" type="password" autocomplete="current-password" required /></label>
        <button type="submit" class="cheio">Entrar</button>
        <p class="meta" style="text-align:center">Ainda não tem conta? <a href="#/cadastro">Cadastre-se</a></p>
      </form>`;
    aoEnviar(document.getElementById("formLogin"), async (d) => {
      const r = await api("/auth/login", { metodo: "POST", corpo: d });
      sessao.salvar(r.token, r.usuario);
      avisar(`Bem-vindo(a), ${r.usuario.nome}!`);
      location.hash = "#/painel";
    });
  }

  function telaCadastro() {
    $app.innerHTML = `
      <h1>Criar conta</h1>
      <p class="sub">Escolha o seu perfil.</p>
      <div class="abas">
        <button type="button" id="abaEmpresa" class="ativa">Sou empresa</button>
        <button type="button" id="abaProf">Sou profissional</button>
      </div>
      <form id="formCadastro" class="card"></form>`;
    const form = document.getElementById("formCadastro");
    const comuns = `
      <label>Nome <input name="nome" required minlength="2" /></label>
      <label>E-mail <input name="email" type="email" autocomplete="username" required /></label>
      <label>Senha (mín. 6 caracteres) <input name="senha" type="password" minlength="6" autocomplete="new-password" required /></label>
      <div class="dupla">
        <label>Telefone <input name="telefone" inputmode="tel" placeholder="DDD + número" /></label>
        <label>Cidade <input name="cidade" /></label>
      </div>`;
    let tipo = "EMPRESA";
    const desenhar = () => {
      document.getElementById("abaEmpresa").classList.toggle("ativa", tipo === "EMPRESA");
      document.getElementById("abaProf").classList.toggle("ativa", tipo === "PROFISSIONAL");
      form.innerHTML =
        comuns +
        (tipo === "EMPRESA"
          ? `<label>CNPJ <input name="cnpj" inputmode="numeric" placeholder="Somente números" required /></label>`
          : `<label>CPF <input name="cpf" inputmode="numeric" placeholder="Somente números" required /></label>
             <div class="dupla">
               <label>Função <input name="funcao" placeholder="Ex.: Garçom" required /></label>
               <label>Categoria <select name="categoria">${opcoes(CATEGORIAS)}</select></label>
             </div>
             <label>Anos de experiência <input name="anosExperiencia" type="number" min="0" max="60" value="0" required /></label>`) +
        `<button type="submit" class="cheio">Criar conta</button>
         <p class="meta" style="text-align:center">Já tem conta? <a href="#/login">Entrar</a></p>`;
    };
    document.getElementById("abaEmpresa").addEventListener("click", () => { tipo = "EMPRESA"; desenhar(); });
    document.getElementById("abaProf").addEventListener("click", () => { tipo = "PROFISSIONAL"; desenhar(); });
    desenhar();

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const botao = form.querySelector("button[type=submit]");
      botao.disabled = true;
      const corpo = dadosDoForm(form);
      if (tipo === "PROFISSIONAL") corpo.anosExperiencia = Number(corpo.anosExperiencia);
      const r = await tentar(() =>
        api(tipo === "EMPRESA" ? "/auth/empresas" : "/auth/profissionais", { metodo: "POST", corpo }),
      );
      if (r) {
        sessao.salvar(r.token, r.usuario);
        avisar("Conta criada com sucesso!");
        location.hash = "#/painel";
      } else botao.disabled = false;
    });
  }

  function sair() {
    sessao.limpar();
    avisar("Você saiu da conta.");
    location.hash = "#/";
    atualizarCasca();
  }

  // ---------- Empresa ----------
  async function telaPainelEmpresa() {
    $app.innerHTML = `
      <div class="linha espaco"><h1>Minhas vagas</h1><a class="btn pequeno" href="#/vaga-nova">+ Nova vaga</a></div>
      <p class="sub">Publique, edite e acompanhe suas solicitações de substituição.</p>
      <div id="lista"><p class="carregando">Carregando…</p></div>`;
    const lista = await tentar(() => api("/vagas/minhas"));
    const alvo = document.getElementById("lista");
    if (!lista) { alvo.innerHTML = `<p class="vazio">Não foi possível carregar.</p>`; return; }
    if (!lista.length) { alvo.innerHTML = `<p class="vazio">Você ainda não publicou vagas.<br /><br /><a class="btn" href="#/vaga-nova">Publicar a primeira</a></p>`; return; }
    alvo.innerHTML = lista
      .map(
        (v) => `
        <div class="card">
          <div class="linha espaco"><h3>${esc(v.titulo)}</h3>${selo(v.status)}</div>
          <p class="meta">📅 ${dataBR(v.dataVaga)} às ${esc(v.horaInicio)} · ${v.duracaoHoras}h · ${esc(v.categoria)}</p>
          <p class="preco">${brl(v.valorTotal)}</p>
          <div class="acoes">
            <a class="btn pequeno" href="#/gerenciar/${v.id}">Gerenciar</a>
            ${v.status === "aberta" ? `<a class="btn sec pequeno" href="#/vaga-editar/${v.id}">Editar</a>` : ""}
            <button class="perigo pequeno" data-remover="${v.id}">Remover</button>
          </div>
        </div>`,
      )
      .join("");
    alvo.querySelectorAll("[data-remover]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!(await confirmar("Remover esta vaga definitivamente?", "Remover"))) return;
        const ok = await tentar(async () => { await api(`/vagas/${b.dataset.remover}`, { metodo: "DELETE" }); return true; });
        if (ok) { avisar("Vaga removida."); telaPainelEmpresa(); }
      }),
    );
  }

  async function telaFormVaga(id) {
    let v = {};
    if (id) {
      $app.innerHTML = `<p class="carregando">Carregando…</p>`;
      v = await tentar(() => api(`/vagas/${id}`));
      if (!v) { $app.innerHTML = `<p class="vazio">Vaga não encontrada.</p>`; return; }
    }
    $app.innerHTML = `
      <a href="#/painel" class="meta">← Minhas vagas</a>
      <h1>${id ? "Editar vaga" : "Nova vaga"}</h1>
      <form id="formVaga" class="card">
        <label>Função / cargo <input name="titulo" required minlength="2" value="${esc(v.titulo)}" placeholder="Ex.: Garçom para evento" /></label>
        <label>Categoria <select name="categoria">${opcoes(CATEGORIAS, v.categoria)}</select></label>
        <label>Descrição <textarea name="descricao" placeholder="Detalhes da substituição">${esc(v.descricao)}</textarea></label>
        <div class="dupla">
          <label>Data <input name="dataVaga" type="date" required value="${v.dataVaga ? String(v.dataVaga).slice(0, 10) : ""}" /></label>
          <label>Início <input name="horaInicio" type="time" required value="${esc(v.horaInicio)}" /></label>
        </div>
        <div class="dupla">
          <label>Duração (horas) <input name="duracaoHoras" type="number" min="1" max="24" required value="${v.duracaoHoras ?? ""}" /></label>
          <label>Valor por hora (R$) <input name="valorHora" type="number" min="1" step="0.01" required value="${v.valorHora ?? ""}" /></label>
        </div>
        <label>Endereço <input name="endereco" value="${esc(v.endereco)}" /></label>
        <button type="submit" class="cheio">${id ? "Salvar alterações" : "Publicar vaga"}</button>
      </form>`;
    aoEnviar(document.getElementById("formVaga"), async (d) => {
      const corpo = { ...d, duracaoHoras: Number(d.duracaoHoras), valorHora: Number(d.valorHora) };
      if (id) {
        await api(`/vagas/${id}`, { metodo: "PUT", corpo });
        avisar("Vaga atualizada.");
        location.hash = `#/gerenciar/${id}`;
      } else {
        const nova = await api("/vagas", { metodo: "POST", corpo });
        avisar("Vaga publicada! Agora convide profissionais.");
        location.hash = `#/gerenciar/${nova.id}`;
      }
    });
  }

  async function telaGerenciar(id) {
    $app.innerHTML = `<p class="carregando">Carregando…</p>`;
    const [v, solicitacoes] = await Promise.all([
      tentar(() => api(`/vagas/${id}`)),
      tentar(() => api(`/vagas/${id}/solicitacoes`)),
    ]);
    if (!v || !solicitacoes) { $app.innerHTML = `<p class="vazio">Não foi possível abrir esta vaga.</p><a class="btn sec cheio" href="#/painel">Voltar</a>`; return; }

    const aceita = solicitacoes.find((s) => s.status === "aceita");
    let avaliacoes = [];
    if (v.status === "concluida") avaliacoes = (await tentar(() => api(`/vagas/${id}/avaliacoes`))) || [];
    const jaAvaliou = avaliacoes.some((a) => a.avaliadorTipo === "EMPRESA");

    $app.innerHTML = `
      <a href="#/painel" class="meta">← Minhas vagas</a>
      <div class="card" style="margin-top:10px">
        <div class="linha espaco"><h1>${esc(v.titulo)}</h1>${selo(v.status)}</div>
        <p class="meta">${esc(v.categoria)} · 📅 ${dataBR(v.dataVaga)} às ${esc(v.horaInicio)} · ${v.duracaoHoras}h</p>
        <p class="preco">${brl(v.valorTotal)}</p>
        ${v.status !== "aberta" && v.contratadaEm ? `<p class="meta">Comissão: ${v.comissaoPercentual}% (${brl(v.valorComissao)}) — apenas registrada, sem cobrança automática.</p>` : ""}
        <div class="acoes">
          ${v.status === "aberta" ? `<a class="btn sec pequeno" href="#/vaga-editar/${v.id}">Editar</a>` : ""}
          ${v.status === "preenchida" ? `<button class="pequeno" id="concluir">Marcar como concluída</button>` : ""}
          ${v.status === "aberta" || v.status === "preenchida" ? `<button class="perigo pequeno" id="cancelar">Cancelar vaga</button>` : ""}
        </div>
      </div>

      <h2>Profissionais convidados</h2>
      <div id="solicitacoes">
        ${solicitacoes.length
          ? solicitacoes.map((s) => `
            <div class="card">
              <div class="linha espaco"><h3>${esc(s.profissional.nome)}</h3>${selo(s.status)}</div>
              <p class="meta">${esc(s.profissional.funcao)} · ${s.profissional.anosExperiencia} ano(s)${s.profissional.cidade ? " · " + esc(s.profissional.cidade) : ""}</p>
              <p class="meta"><span class="estrelas">${estrelas(s.profissional.notaMedia || 0)}</span> ${(s.profissional.notaMedia || 0).toFixed(1)}</p>
            </div>`).join("")
          : `<p class="vazio">Nenhum convite enviado ainda.</p>`}
      </div>

      ${v.status === "aberta" ? `
        <div class="acoes">
          <button id="convidarAuto">Convidar até 3 automaticamente</button>
          <button class="sec" id="escolher">Escolher profissionais</button>
        </div>` : ""}

      ${v.status === "concluida" && aceita ? `
        <h2>Avaliações</h2>
        ${avaliacoes.map((a) => `
          <div class="card">
            <p class="estrelas">${estrelas(a.nota)} <span class="meta">${a.avaliadorTipo === "EMPRESA" ? "sua avaliação" : "do profissional"}</span></p>
            ${a.comentario ? `<p>${esc(a.comentario)}</p>` : ""}
          </div>`).join("")}
        ${jaAvaliou ? "" : `<button id="avaliar" class="cheio">Avaliar ${esc(aceita.profissional.nome)}</button>`}` : ""}`;

    const el = (s) => document.getElementById(s);
    el("concluir")?.addEventListener("click", async () => {
      const ok = await tentar(async () => { await api(`/vagas/${id}/status`, { metodo: "PATCH", corpo: { status: "concluida" } }); return true; });
      if (ok) { avisar("Vaga concluída. Avalie o profissional!"); telaGerenciar(id); }
    });
    el("cancelar")?.addEventListener("click", async () => {
      if (!(await confirmar("Cancelar esta vaga? Os convites pendentes expiram.", "Cancelar vaga"))) return;
      const ok = await tentar(async () => { await api(`/vagas/${id}/status`, { metodo: "PATCH", corpo: { status: "cancelada" } }); return true; });
      if (ok) { avisar("Vaga cancelada."); telaGerenciar(id); }
    });
    el("convidarAuto")?.addEventListener("click", async () => {
      const r = await tentar(() => api(`/vagas/${id}/solicitacoes`, { metodo: "POST", corpo: {} }));
      if (r) { avisar(`${r.notificados} convite(s) enviado(s).`); telaGerenciar(id); }
    });
    el("escolher")?.addEventListener("click", () => escolherProfissionais(v, solicitacoes));
    el("avaliar")?.addEventListener("click", () => modalAvaliacao(id, () => telaGerenciar(id)));
  }

  async function escolherProfissionais(vaga, jaConvidados) {
    const lista = await tentar(() => api(`/profissionais?categoria=${encodeURIComponent(vaga.categoria)}`));
    if (!lista) return;
    const ids = new Set(jaConvidados.map((s) => s.profissional.id));
    const disponiveis = lista.filter((p) => !ids.has(p.id));
    if (!disponiveis.length) { avisar("Nenhum profissional disponível nesta categoria.", true); return; }
    abrirModal(`
      <h2>Escolher profissionais</h2>
      <form id="formEscolha">
        ${disponiveis.map((p) => `
          <label class="check card" style="margin:0">
            <input type="checkbox" name="p" value="${p.id}" />
            <span>${esc(p.nome)}<br /><span class="meta">${esc(p.funcao)} · ${p.anosExperiencia} ano(s) · ★ ${(p.notaMedia || 0).toFixed(1)}</span></span>
          </label>`).join("")}
        <div class="acoes"><button type="submit">Enviar convites</button><button type="button" class="sec" data-fechar>Cancelar</button></div>
      </form>`);
    aoEnviar(document.getElementById("formEscolha"), async (_d, form) => {
      const escolhidos = [...form.querySelectorAll("input[name=p]:checked")].map((i) => Number(i.value));
      if (!escolhidos.length) throw new Error("Selecione ao menos um profissional.");
      const r = await api(`/vagas/${vaga.id}/solicitacoes`, { metodo: "POST", corpo: { profissionalIds: escolhidos } });
      $modal.close();
      avisar(`${r.notificados} convite(s) enviado(s).`);
      telaGerenciar(vaga.id);
    });
  }

  function modalAvaliacao(vagaId, aposSalvar) {
    abrirModal(`
      <h2>Deixe sua avaliação</h2>
      <form id="formAvaliacao">
        <label>Nota
          <select name="nota">
            <option value="5">★★★★★ — Excelente</option>
            <option value="4">★★★★ — Muito bom</option>
            <option value="3">★★★ — Bom</option>
            <option value="2">★★ — Regular</option>
            <option value="1">★ — Ruim</option>
          </select>
        </label>
        <label>Comentário (opcional) <textarea name="comentario" maxlength="500"></textarea></label>
        <div class="acoes"><button type="submit">Enviar avaliação</button><button type="button" class="sec" data-fechar>Cancelar</button></div>
      </form>`);
    aoEnviar(document.getElementById("formAvaliacao"), async (d) => {
      await api(`/vagas/${vagaId}/avaliacoes`, { metodo: "POST", corpo: { nota: Number(d.nota), comentario: d.comentario } });
      $modal.close();
      avisar("Avaliação enviada. Obrigado!");
      aposSalvar();
    });
  }

  async function telaAssinatura() {
    $app.innerHTML = `<p class="carregando">Carregando…</p>`;
    const a = await tentar(() => api("/empresas/me/assinatura"));
    if (!a) { $app.innerHTML = `<p class="vazio">Não foi possível carregar o plano.</p>`; return; }
    $app.innerHTML = `
      <h1>Plano e comissão</h1>
      <p class="sub">Contratações confirmadas neste mês: <strong>${a.contratacoesNoMes}</strong> de ${a.planoAtual.contratacoesSemComissao} sem comissão.</p>
      ${a.planos.map((p) => `
        <div class="card plano ${p.id === a.planoAtual.id ? "atual" : ""}">
          <div class="linha espaco"><h3>${esc(p.nome)}</h3><span class="preco">${brl(p.precoMensal)}/mês</span></div>
          <ul>
            <li>${p.contratacoesSemComissao} contratações por mês sem comissão</li>
            <li>${p.percentualComissao}% de comissão nas seguintes</li>
          </ul>
          ${p.id === a.planoAtual.id
            ? `<span class="selo">Plano atual</span>`
            : `<button class="pequeno" data-plano="${p.id}">Escolher ${esc(p.nome)}</button>`}
        </div>`).join("")}
      <p class="meta">O sistema registra o plano e as comissões, mas não há cobrança automática integrada.</p>`;
    $app.querySelectorAll("[data-plano]").forEach((b) =>
      b.addEventListener("click", async () => {
        const ok = await tentar(async () => { await api("/empresas/me/assinatura", { metodo: "PUT", corpo: { plano: b.dataset.plano } }); return true; });
        if (ok) { avisar("Plano atualizado!"); telaAssinatura(); }
      }),
    );
  }

  // ---------- Profissional ----------
  async function telaPainelProfissional() {
    $app.innerHTML = `
      <h1>Meus convites</h1>
      <p class="sub">Aceite uma vaga para confirmar sua participação.</p>
      <div id="lista"><p class="carregando">Carregando…</p></div>`;
    const lista = await tentar(() => api("/solicitacoes/minhas"));
    const alvo = document.getElementById("lista");
    if (!lista) { alvo.innerHTML = `<p class="vazio">Não foi possível carregar.</p>`; return; }
    if (!lista.length) { alvo.innerHTML = `<p class="vazio">Você ainda não recebeu convites.<br />Mantenha seu perfil completo e disponível.</p>`; return; }
    alvo.innerHTML = lista
      .map(
        (c) => `
        <div class="card">
          <div class="linha espaco"><h3>${esc(c.vaga.titulo)}</h3>${selo(c.status)}</div>
          <p class="meta">🏢 ${esc(c.vaga.empresaNome)} · ${esc(c.vaga.categoria)}</p>
          <p class="meta">📅 ${dataBR(c.vaga.dataVaga)} às ${esc(c.vaga.horaInicio)} · ${c.vaga.duracaoHoras}h${c.vaga.endereco ? " · 📍 " + esc(c.vaga.endereco) : ""}</p>
          ${c.vaga.descricao ? `<p>${esc(c.vaga.descricao)}</p>` : ""}
          <p class="preco">${brl(c.vaga.valorTotal)}</p>
          <div class="acoes">
            ${c.status === "enviado" ? `<button class="pequeno" data-aceitar="${c.id}">Aceitar</button><button class="perigo pequeno" data-recusar="${c.id}">Recusar</button>` : ""}
            ${c.status === "aceita" && c.vaga.status === "concluida" ? `<button class="sec pequeno" data-avaliar="${c.vaga.id}">Avaliar empresa</button>` : ""}
          </div>
        </div>`,
      )
      .join("");
    const acao = (seletor, caminho, mensagem) =>
      alvo.querySelectorAll(seletor).forEach((b) =>
        b.addEventListener("click", async () => {
          const chave = Object.values(b.dataset)[0];
          const ok = await tentar(async () => { await api(`/solicitacoes/${chave}/${caminho}`, { metodo: "PATCH" }); return true; });
          if (ok) { avisar(mensagem); telaPainelProfissional(); }
        }),
      );
    acao("[data-aceitar]", "aceitar", "Participação confirmada! Você ficará indisponível até a vaga terminar.");
    acao("[data-recusar]", "recusar", "Convite recusado.");
    alvo.querySelectorAll("[data-avaliar]").forEach((b) =>
      b.addEventListener("click", () => modalAvaliacao(b.dataset.avaliar, telaPainelProfissional)),
    );
  }

  // ---------- Perfil ----------
  async function telaPerfil() {
    $app.innerHTML = `<p class="carregando">Carregando…</p>`;
    if (ehEmpresa()) {
      const e = await tentar(() => api("/empresas/me"));
      if (!e) return;
      $app.innerHTML = `
        <h1>Perfil da empresa</h1>
        <div class="card">
          <h3>${esc(e.nome)}</h3>
          <p class="meta">CNPJ ${esc(e.cnpj)}</p>
          <p class="meta">${esc(e.email)}${e.telefone ? " · " + esc(e.telefone) : ""}${e.cidade ? " · " + esc(e.cidade) : ""}</p>
          <p>Plano atual: <span class="selo">${esc(e.plano)}</span></p>
          <div class="acoes"><a class="btn sec pequeno" href="#/assinatura">Mudar plano</a></div>
        </div>
        <button class="perigo cheio" id="sair">Sair da conta</button>`;
    } else {
      const p = await tentar(() => api("/profissionais/me"));
      if (!p) return;
      $app.innerHTML = `
        <h1>Meu perfil</h1>
        <p class="sub"><span class="estrelas">${estrelas(p.notaMedia || 0)}</span> ${(p.notaMedia || 0).toFixed(1)} · ${esc(p.email)}</p>
        <form id="formPerfil" class="card">
          <label>Nome <input name="nome" required minlength="2" value="${esc(p.nome)}" /></label>
          <div class="dupla">
            <label>Telefone <input name="telefone" inputmode="tel" value="${esc(p.telefone)}" /></label>
            <label>Cidade <input name="cidade" value="${esc(p.cidade)}" /></label>
          </div>
          <div class="dupla">
            <label>Função <input name="funcao" required value="${esc(p.funcao)}" /></label>
            <label>Categoria <select name="categoria">${opcoes(CATEGORIAS, p.categoria)}</select></label>
          </div>
          <label>Anos de experiência <input name="anosExperiencia" type="number" min="0" max="60" required value="${p.anosExperiencia}" /></label>
          <label class="check"><input type="checkbox" name="disponivel" ${p.disponivel ? "checked" : ""} /> Disponível para receber convites</label>
          <button type="submit" class="cheio">Salvar perfil</button>
        </form>
        <button class="perigo cheio" id="sair">Sair da conta</button>`;
      const form = document.getElementById("formPerfil");
      form.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const d = dadosDoForm(form);
        const corpo = {
          nome: d.nome,
          telefone: d.telefone,
          cidade: d.cidade,
          funcao: d.funcao,
          categoria: d.categoria,
          anosExperiencia: Number(d.anosExperiencia),
          disponivel: form.disponivel.checked,
        };
        const r = await tentar(() => api("/profissionais/me", { metodo: "PATCH", corpo }));
        if (r) {
          sessao.salvar(sessao.token, { ...sessao.usuario, nome: r.nome });
          atualizarCasca();
          avisar("Perfil atualizado.");
        }
      });
    }
    document.getElementById("sair").addEventListener("click", sair);
  }

  // ---------- Roteador ----------
  const exigir = (tipo) => {
    if (!sessao.token) { location.hash = "#/login"; return false; }
    if (tipo && sessao.usuario?.tipo !== tipo) { location.hash = "#/painel"; return false; }
    return true;
  };

  async function rotear() {
    atualizarCasca();
    const caminho = (location.hash || "#/").slice(1);
    const seg = caminho.split("/").filter(Boolean);
    window.scrollTo(0, 0);

    if (!seg.length) return telaVagas();
    switch (seg[0]) {
      case "vaga": return telaDetalheVaga(seg[1]);
      case "login": return telaLogin();
      case "cadastro": return telaCadastro();
      case "painel":
        if (!exigir()) return;
        return ehEmpresa() ? telaPainelEmpresa() : telaPainelProfissional();
      case "vaga-nova": if (!exigir("EMPRESA")) return; return telaFormVaga();
      case "vaga-editar": if (!exigir("EMPRESA")) return; return telaFormVaga(seg[1]);
      case "gerenciar": if (!exigir("EMPRESA")) return; return telaGerenciar(seg[1]);
      case "assinatura": if (!exigir("EMPRESA")) return; return telaAssinatura();
      case "perfil": if (!exigir()) return; return telaPerfil();
      default: $app.innerHTML = `<p class="vazio">Página não encontrada.</p><a class="btn cheio" href="#/">Ir para o início</a>`;
    }
  }

  window.addEventListener("hashchange", rotear);
  rotear();

  // ---------- PWA: service worker ----------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
})();
