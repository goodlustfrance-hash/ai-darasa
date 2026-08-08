"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { FileText, ChevronRight, Clock, Plus, Eye } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Button }     from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge }      from "@/components/ui/badge";
import { PREDEFINED_PAGES, loadPage } from "@/lib/site-pages";
import { cn }         from "@/lib/utils";

const PAGE_ICONS: Record<string, string> = {
  about:   "🏢",
  faq:     "❓",
  terms:   "📄",
  privacy: "🔒",
};

export default function PagesListPage() {
  const [pages, setPages] = React.useState(PREDEFINED_PAGES);

  React.useEffect(() => {
    setPages(PREDEFINED_PAGES.map(p => loadPage(p.slug)));
  }, []);

  return (
    <PageTransition>
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-8">

        {/* En-tête */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f1f3d] text-white shadow">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-[#0f1f3d]">Pages du site</h1>
              <p className="text-sm text-gray-500">Éditeur de contenu par blocs</p>
            </div>
          </div>
        </div>

        {/* Liste des pages */}
        <div className="space-y-3">
          {pages.map((page, i) => {
            const blockCount = page.blocks.length;
            const hasContent = blockCount > 0;
            return (
              <motion.div
                key={page.slug}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.07 }}
              >
                <Link href={`/admin-super/pages/${page.slug}`} className="group block">
                  <Card className={cn(
                    "cursor-pointer transition-all hover:shadow-md hover:border-[#0f1f3d]/30",
                    hasContent ? "border-[#0f1f3d]/20" : "border-gray-200"
                  )}>
                    <CardContent className="flex items-center gap-4 px-5 py-4">
                      <span className="text-2xl">{PAGE_ICONS[page.slug] ?? "📄"}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-[#0f1f3d] group-hover:underline">
                            {page.title}
                          </p>
                          {hasContent ? (
                            <Badge className="bg-emerald-100 text-emerald-700 text-[10px]">
                              {blockCount} bloc{blockCount > 1 ? "s" : ""}
                            </Badge>
                          ) : (
                            <Badge className="bg-gray-100 text-gray-500 text-[10px]">
                              Vide
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-gray-400 truncate">{page.description}</p>
                        {page.updatedAt && (
                          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-gray-400">
                            <Clock className="h-3 w-3" />
                            Modifié le {new Date(page.updatedAt).toLocaleDateString("fr-FR")}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {hasContent && (
                          <Link
                            href={`/${page.slug}`}
                            target="_blank"
                            onClick={e => e.stopPropagation()}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-[#0f1f3d]"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                        )}
                        <ChevronRight className="h-5 w-5 text-gray-300 group-hover:text-[#0f1f3d] transition-colors" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </div>

        {/* Note */}
        <p className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          💡 Cliquez sur une page pour ouvrir l&apos;éditeur de blocs. Les modifications sont
          sauvegardées en local et appliquées instantanément à la page publique.
        </p>
      </div>
    </PageTransition>
  );
}
