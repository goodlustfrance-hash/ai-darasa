import type { MetadataRoute } from "next";

export default function manifest():MetadataRoute.Manifest {
  return {
    name:"AI Darasa", short_name:"AI Darasa", start_url:"/", display:"standalone",
    background_color:"#f8f6f0", theme_color:"#0b203a",
    icons:[{src:"/logo.png",sizes:"any",type:"image/png"}],
  };
}
