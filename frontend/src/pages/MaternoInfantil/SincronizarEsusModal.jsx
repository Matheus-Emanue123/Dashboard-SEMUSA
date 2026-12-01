import { useState } from "react";
import Modal from "../AdminUsuarios/Modal";
import { apiFetch } from "../../services/api";

// Pede CPF/senha do e-SUS Data e dispara a coleta. As credenciais não são guardadas.
export default function SincronizarEsusModal({ onClose, onDone }) {
  const [cpf, setCpf] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cpfDigitos = cpf.replace(/\D/g, "");

  const submit = async (e) => {
    e.preventDefault();
    if (enviando) return;
    setErro("");
    if (cpfDigitos.length !== 11) {
      setErro("Informe um CPF com 11 dígitos.");
      return;
    }
    setEnviando(true);
    try {
      const resultado = await apiFetch("/materno-infantil/esus-data/sincronizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cpf: cpfDigitos, senha }),
      });
      setSenha("");
      onDone(resultado);
    } catch (err) {
      let message;
      if (err.status === 400) message = err.message || "CPF ou senha do e-SUS Data inválidos.";
      else if (err.status === 401) message = "Sua sessão expirou. Entre novamente no painel.";
      else if (err.status === 403) message = "Somente usuários com perfil OPERADOR ou ADMIN podem sincronizar.";
      else if (err.status === 409) message = "Já existe uma sincronização em andamento. Aguarde e tente de novo.";
      else if (err.status === 429) message = "Muitas tentativas. Aguarde um minuto antes de tentar novamente.";
      else if (!err.status) message = "Não foi possível conectar ao servidor. Verifique sua conexão.";
      else message = err.message || "Não foi possível sincronizar com o e-SUS Data.";
      setErro(message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Sincronizar dados do e-SUS" subtitle="Entre com seu usuário do e-SUS Data. As credenciais são usadas só nesta coleta.">
      <form onSubmit={submit}>
        <label className="admin-modal__field">
          CPF
          <input
            className="admin-users__input"
            inputMode="numeric"
            autoComplete="username"
            placeholder="000.000.000-00"
            value={cpf}
            onChange={(e) => setCpf(e.target.value)}
            disabled={enviando}
            required
            autoFocus
          />
        </label>
        <label className="admin-modal__field">
          Senha
          <input
            className="admin-users__input"
            type="password"
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            disabled={enviando}
            maxLength={128}
            required
          />
        </label>

        {erro && <p className="admin-users__feedback admin-users__feedback--erro" role="alert">{erro}</p>}
        {enviando && <p role="status">Coletando indicadores do e-SUS Data, isso pode levar alguns minutos...</p>}

        <div className="admin-modal__footer">
          <button type="button" className="admin-users__btn admin-users__btn--ghost" onClick={onClose} disabled={enviando}>
            Cancelar
          </button>
          <button type="submit" className="admin-users__btn" disabled={enviando || !senha} aria-busy={enviando}>
            {enviando ? "Sincronizando..." : "Sincronizar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
