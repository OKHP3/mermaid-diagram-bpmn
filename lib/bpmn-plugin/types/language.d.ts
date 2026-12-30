import type { DiagramPlugin } from 'mermaid';

type ParseResult = Exclude<ReturnType<DiagramPlugin['parse']>, { lean: true }>;
type Range = ParseResult['diagnostics'][number]['range'];
interface Document {
  readonly text: string;
  readonly result: ParseResult;
}
interface Completion {
  readonly label: string;
  readonly kind: 'keyword' | 'node' | 'subgraph' | 'constant';
  readonly insertText: string;
  readonly range: Range;
  readonly detail?: string;
  readonly documentation?: string;
}

/**
 * Editor support for process-map: a facet for `createLanguageService()` from
 * `@mermaid-js/language-service`, which passes it `LanguageFacet`'s arguments.
 */
export declare const language: {
  readonly id: string;
  readonly categories: Readonly<Record<number, 'Other' | 'Comment' | 'Meta' | 'Keyword' | 'Constant' | 'Variable' | 'String' | 'Operator' | 'Punctuation'>>;
  readonly namespaces: readonly (readonly string[])[];
  readonly declaredOnly: boolean;
  parse(text: string, options: { keepTokens: true; probe?: number }): ParseResult;
  isValidId(name: string, kind?: string): string | undefined;
  completions(probe: NonNullable<ParseResult['probe']>, document: Document): Completion[];
  hover(
    at: {
      readonly offset: number;
      readonly token?: { readonly kind: number; readonly range: Range };
      readonly symbol?: NonNullable<ParseResult['symbols']>[number];
    },
    document: Document
  ): { readonly range: Range; readonly contents: string } | undefined;
};
