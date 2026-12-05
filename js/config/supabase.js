// ============================================================
//  Configuración global de Supabase y constantes compartidas
// ============================================================

export const SUPABASE_URL = 'https://mbqtdmioromvsovqzxck.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1icXRkbWlvcm9tdnNvdnF6eGNrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI4Mzc1NjEsImV4cCI6MjA4ODQxMzU2MX0.eGcA-Q1MPovQAm73OxY6a4k_TFmiCZpSGCFhVfd9yQk';
export const PASSWORD_RESET_REDIRECT_URL = 'https://josch01.github.io/Exam-Prepa/';

export const KATEX_DELIMITERS = [
  { left: '$$', right: '$$', display: true },
  { left: '\\[', right: '\\]', display: true },
  { left: '$', right: '$', display: false },
  { left: '\\(', right: '\\)', display: false }
];

let clientInstance = null;

/**
 * Devuelve la instancia singleton del cliente de Supabase.
 */
export function getSupabaseClient() {
  if (!clientInstance) {
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      throw new Error('La librería de Supabase no está cargada.');
    }
    clientInstance = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return clientInstance;
}
