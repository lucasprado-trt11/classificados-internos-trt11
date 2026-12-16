// Configuração por variáveis de ambiente (ver .env.example).
export const config = {
  port: Number(process.env.PORT || 3411),
  dbPath: process.env.DB_PATH || 'data/classificados.db',
  baseUrl: process.env.BASE_URL || `http://localhost:${process.env.PORT || 3411}`,
  // "demo": login por personas fictícias. Em produção, substituir por provedor institucional (SSO/LDAP/OIDC).
  authMode: process.env.AUTH_MODE || 'demo',
  seedDemo: process.env.SEED_DEMO !== '0',
  workerIntervalMs: Number(process.env.WORKER_INTERVAL_MS || 3000),
  fusoPadrao: 'America/Manaus',
};

// Parâmetros ajustáveis pela administração (tabela `configuracoes`); valores iniciais.
export const CONFIG_PADRAO = {
  email_simular_falha: '0', // "1" força falha do envio simulado (teste de RF14 / retentativas)
  email_max_tentativas: '3',
  email_intervalo_retentativa_s: '60',
  sessao_ociosa_min: '30',
  retencao_meses: '', // a definir institucionalmente (PRD §16.1) — não aplicado no protótipo
};
