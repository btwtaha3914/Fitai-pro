import { notFound } from "next/navigation";
import { pages, modules, path, dashboard } from "../../lib/data";
import { PublicSite } from "../../components/PublicSite";
import {redirect} from "next/navigation";
type Props = { params: Promise<{ route?: string[] }> };
const routes = [
  "/",
  ...pages.slice(1).map((x) => "/" + path(x)),

];
export function generateStaticParams() {
  return routes.map((x) => ({ route: x.split("/").filter(Boolean) }));
}
async function index({ params }: Props) {
  const i = routes.indexOf("/" + ((await params).route || []).join("/"));
  if (i < 0) notFound();
  return i;
}
export async function generateMetadata(p: Props) {
  const i = await index(p);
  return { title: pages[i], robots: { index: (i < 6 && i!==4)||i===8 } };
}
export default async function Page(p: Props) {
  const i = await index(p);
  if(i===4)redirect(dashboard(8));return <PublicSite key={i} i={i}/>;
}