"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { KeyRound, MailCheck, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";

const offline = "Connexion interrompue. Réessayez.";
async function post(data:Record<string,string>, signal?:AbortSignal) {
  const res = await fetch("/api/auth/password-reset", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify(data), signal, cache:"no-store",
  });
  if (!res.ok) throw new Error((await res.json().catch(()=>null))?.error || offline);
}

export function PasswordRecovery({reset}:{reset:boolean}) {
  const token = useRef("");
  const [state, set] = useState<"check"|"form"|"invalid"|"done">(reset?"check":"form");
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  useEffect(()=>{
    if (!reset) return;
    const controller = new AbortController();
    token.current ||= window.location.hash.slice(1);
    window.history.replaceState(window.history.state,"",window.location.pathname);
    post({action:"check",token:token.current},controller.signal)
      .then(()=>{if(!controller.signal.aborted)set("form");})
      .catch(e=>{if(!controller.signal.aborted){fail(e.message || offline);set("invalid");}});
    return ()=>controller.abort();
  },[reset]);

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") || "");
    if (reset && password !== data.get("confirm")) return fail("Les mots de passe ne correspondent pas.");
    lock(true);
    fail("");
    try {
      if (reset) await post({action:"reset",token:token.current,password});
      else await post({action:"request",email:String(data.get("email"))});
      token.current="";
      set("done");
    } catch(e) { fail(e instanceof Error ? e.message : offline); }
    finally {lock(false);}
  }

  const done = state==="done";
  const Icon = done ? (reset ? CircleCheck : MailCheck) : KeyRound;
  return <div className="w-full max-w-md">
    <div className="glass-strong space-y-5 rounded-2xl p-6 sm:p-8">
      <Icon aria-hidden className="h-11 w-11 rounded-xl bg-orange-100 p-2 text-orange-800"/>
      <h1 className="text-2xl font-bold">{done ? (reset?"Mot de passe modifié":"Consultez vos e-mails") :
        (reset?"Nouveau mot de passe":"Mot de passe oublié ?")}</h1>
      <div role="status" className="text-sm leading-relaxed">
        {state==="check" ? "Vérification du lien…" : done ? (reset ?
          "Vos sessions ont été fermées. Connectez-vous avec votre nouveau mot de passe." :
          "Si un compte correspond à cette adresse, vous recevrez un lien valable 30 minutes. Vérifiez aussi vos spams. Seul le dernier lien demandé fonctionne.") :
          state==="form" && (reset ? "Utilisez au moins 10 caractères, une majuscule, une minuscule et un chiffre." :
          "Saisissez l’adresse e-mail utilisée pour votre compte AI Darasa.")}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {state==="form" && <form onSubmit={submit} className="space-y-4">
        {reset ? <>
          <div className="space-y-2"><Label htmlFor="password">Nouveau mot de passe</Label>
            <PasswordInput required id="password" name="password" autoComplete="new-password" minLength={10} maxLength={72}/></div>
          <div className="space-y-2"><Label htmlFor="confirm">Confirmez le mot de passe</Label>
            <PasswordInput required id="confirm" name="confirm" autoComplete="new-password" minLength={10} maxLength={72}/></div>
        </> : <div className="space-y-2"><Label htmlFor="email">Email</Label>
          <Input required id="email" name="email" type="email" autoComplete="email" maxLength={255}/></div>}
        <Button type="submit" variant="gradient" disabled={busy} className="w-full">
          {busy?"Veuillez patienter…":reset?"Enregistrer le mot de passe":"Recevoir le lien"}
        </Button>
      </form>}
      {reset && (state==="invalid" || error) && <Link className="block text-sm underline" href="/forgot-password">Demander un nouveau lien</Link>}
      <Link className="block text-center text-sm font-semibold underline underline-offset-4" href="/login">Retour à la connexion</Link>
    </div>
  </div>;
}
