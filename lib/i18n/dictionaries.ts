import type { DeepStrings, Lang } from "./types";

const en = {
  common: {
    appName: "ApplyTide",
    tagline: "job search agent",
    language: "Language",
    loading: "Loading…",
    genericError: "Something went wrong. Try again in a moment.",
    signOut: "Sign out",
    signedInAs: "Signed in as",
    skipToContent: "Skip to content",
    notFound: "Not found",
    notFoundBody: "This page doesn't exist or was removed.",
    backHome: "Back to Inbox",
  },
  nav: {
    label: "Pages",
    inbox: "Inbox",
    pipeline: "Pipeline",
    sources: "Sources",
    runs: "Runs",
    profile: "Profile",
    agents: "Agents",
  },
  login: {
    label: "Private workspace",
    title: "Sign in",
    lead: "Your applications, runs and answers are private. Only the owner's Google account opens this workspace.",
    google: "Continue with Google",
    loading: "Opening Google…",
    deniedTitle: "This account can't open ApplyTide",
    deniedBody: "isn't the owner's account. Sign in with the owner's Google account.",
    other: "Use another account",
    agents: "Agents don't sign in here. They connect to the MCP with their own token.",
    notConfigured: "Sign-in isn't configured yet.",
  },
  splash: {
    enter: "Enter",
  },
};

export type Dict = DeepStrings<typeof en>;

const pt: Dict = {
  common: {
    appName: "ApplyTide",
    tagline: "tracker de vagas",
    language: "Idioma",
    loading: "Carregando…",
    genericError: "Algo deu errado. Tente de novo em instantes.",
    signOut: "Sair",
    signedInAs: "Conectado como",
    skipToContent: "Pular para o conteúdo",
    notFound: "Não encontrado",
    notFoundBody: "Esta página não existe ou foi removida.",
    backHome: "Voltar para Precisa de você",
  },
  nav: {
    label: "Páginas",
    inbox: "Precisa de você",
    pipeline: "Vagas",
    sources: "Plataformas",
    runs: "Execuções",
    profile: "Minhas informações",
    agents: "Agentes",
  },
  login: {
    label: "Espaço privado",
    title: "Entrar",
    lead: "Suas candidaturas, execuções e respostas são privadas. Só a conta Google do dono abre este espaço.",
    google: "Continuar com Google",
    loading: "Abrindo o Google…",
    deniedTitle: "Esta conta não abre o ApplyTide",
    deniedBody: "não é a conta do dono. Entre com a conta Google do dono.",
    other: "Usar outra conta",
    agents: "Agentes não entram por aqui. Eles se conectam ao MCP com o próprio token.",
    notConfigured: "O login ainda não foi configurado.",
  },
  splash: {
    enter: "Entrar",
  },
};

export const dictionaries: Record<Lang, Dict> = { en, pt };
