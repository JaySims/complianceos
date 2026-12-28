
"use client";

import React, { useState } from "react";
import { FileText } from "lucide-react";

import UploadCard from "@/components/documents/UploadCard";
import DocumentGrid from "@/components/documents/DocumentGrid";

export default function DocumentsPage() {
  const [refreshKey, setRefreshKey] = useState(0);

  function handleUploadComplete() {
    setRefreshKey((current) => current + 1);
  }

  return (
    <main className="spatial-operation op-vault">
      <header className="op-heading">
        <span className="op-heading-icon"><FileText aria-hidden="true" /></span>
        <div>
          <h1>Document vault</h1>
          <p><strong>Trust begins with evidence.</strong>{" "}Manage supporting records in your organisation&apos;s private vault.</p>
        </div>
      </header>

      <div className="op-vault-grid">
        <UploadCard onUploadComplete={handleUploadComplete} />
        <DocumentGrid refreshKey={refreshKey} />
      </div>
    </main>
  );
}
