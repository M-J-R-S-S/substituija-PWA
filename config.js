// URL base da API. Em produção, troque pela URL do seu backend na Vercel (terminando em /api).
const PRODUCAO = "https://SEU-BACKEND.vercel.app/api";
const LOCAL = "http://localhost:3000/api";

window.API_URL =
  location.hostname === "localhost" || location.hostname === "127.0.0.1" ? LOCAL : PRODUCAO;
