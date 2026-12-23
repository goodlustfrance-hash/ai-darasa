"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "./input";
import { cn } from "@/lib/utils";

export function PasswordInput({className, ...props}: Omit<InputProps,"type">) {
  const [visible, show] = useState(false);
  const label = visible ? "Masquer le mot de passe" : "Afficher le mot de passe";
  const Icon = visible ? EyeOff : Eye;
  return <div className="relative w-full min-w-0">
    <Input {...props} type={visible ? "text" : "password"}
      className={cn("min-h-11 [&::-ms-reveal]:hidden",className)}
      style={{...props.style,paddingInlineEnd:"3rem"}} />
    <button type="button" aria-controls={props.id} aria-label={label} title={label}
      disabled={props.disabled} onMouseDown={event=>event.preventDefault()}
      onClick={()=>show(value=>!value)}
      className="absolute inset-y-0 end-0 flex w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
      <Icon size={20} aria-hidden="true"/>
    </button>
  </div>;
}
