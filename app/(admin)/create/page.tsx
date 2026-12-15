import { hasLlm, hasGoogleSheets } from "@/lib/env";
import { CreateForm } from "@/components/create-form";
import { CsvImportForm } from "@/components/csv-import-form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const dynamic = "force-dynamic";

export default function CreatePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-lg font-semibold">Create a packet</h1>
        <p className="text-sm text-muted-foreground">
          Pull matching questions from the sheet (and optionally the web), or build the packet
          from a CSV you already have.
        </p>
      </div>
      <Tabs defaultValue="sheet">
        <TabsList>
          <TabsTrigger value="sheet">From sheet</TabsTrigger>
          <TabsTrigger value="csv">Build with CSV</TabsTrigger>
        </TabsList>
        <TabsContent value="sheet">
          <CreateForm llmReady={hasLlm()} sheetsReady={hasGoogleSheets()} />
        </TabsContent>
        <TabsContent value="csv">
          <CsvImportForm />
        </TabsContent>
      </Tabs>
    </div>
  );
}
