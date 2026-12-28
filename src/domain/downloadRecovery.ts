export type Recovery = "link" | "folder" | "password" | "retry";

export function downloadRecovery(message: string | null, extraction: boolean): Recovery {
  const text = (message ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (extraction) return /senha|password|passphrase/.test(text) ? "password" : "retry";
  if (/os error (?:112|39|28)\b|enospc|disk (?:is )?full|no space left|not enough (?:disk )?space|disco (?:esta )?cheio|espaco insuficiente|nao ha espaco|sem espaco|espaco.*insuficiente/.test(text)) return "folder";
  if (/\b(?:http(?: range)?[ (:]+|status(?: code)?[ :]+)(?:403|410)\b|\b(?:403 forbidden|410 gone)\b|(?:link|url|assinatura).*expir|expired (?:url|link|signature)/.test(text)) return "link";
  return "retry";
}
