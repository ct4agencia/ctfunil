export const MCP_URL = "https://ctfunil.vercel.app/api/mcp";

export const scopeLabels = {
  leitura: "Leitura",
  edicao: "Edição",
  publicacao: "Publicação",
  exclusao: "Exclusão",
} as const;
export type Scope = keyof typeof scopeLabels;

export const catalog = {
  listar_funis: { scope: "leitura", description: "Lista os funis e seus status." },
  consultar_funil: { scope: "leitura", description: "Lê a estrutura, os IDs e as configurações de um funil." },
  criar_funil: { scope: "edicao", description: "Cria um rascunho com um modelo do construtor." },
  editar_funil: { scope: "edicao", description: "Edita nome, etapas, blocos e alternativas de um rascunho Layers." },
  configurar_funil: { scope: "edicao", description: "Configura aparência, cabeçalho, SEO, domínio, pixels e checkout de um rascunho." },
  duplicar_funil: { scope: "edicao", description: "Cria uma cópia em rascunho." },
  publicar_funil: { scope: "publicacao", description: "Publica um rascunho e retorna a URL pública. Exige confirmação explícita do usuário para o slug." },
  despublicar_funil: { scope: "publicacao", description: "Volta um funil publicado para rascunho. Exige confirmação explícita do usuário para o slug." },
  apagar_funil: { scope: "exclusao", description: "Apaga um rascunho. Exige confirmação explícita do usuário para o slug." },
} as const satisfies Record<string, { scope: Scope; description: string }>;
