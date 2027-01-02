import { Redirect, useParams } from "wouter";
import { EXAMPLE_INFO, exampleSlug } from "@/lib/example-info";
import NotFound from "@/pages/not-found";

/**
 * /examples/<slug> is the address to share: it has its own link preview (scripts/page-previews.mjs).
 * A person who opens it goes on to the workbench, with the page and level in the address kept.
 */
export default function ExampleLink() {
  const { slug } = useParams<{ slug: string }>();
  const example = EXAMPLE_INFO.find(({ id }) => exampleSlug(id) === slug);
  if (!example) return <NotFound />;

  const params = new URLSearchParams(window.location.search);
  params.delete("src");
  params.set("example", example.id);
  return <Redirect to={`/playground?${params}`} replace />;
}
