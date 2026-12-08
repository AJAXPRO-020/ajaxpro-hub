import type { Session } from "./discord-auth";
import { esc } from "./motm-view";
import { permissions, type Permission } from "./permissions.config";
import { sessionHasPermission } from "./server-permissions";

export type ToolSection = "team" | "admin";
export type PortalTool = {
  id: string;
  title: string;
  description: string;
  href: string;
  section: ToolSection;
  external: boolean;
  requiredPermission?: Permission;
  status?: string;
  order: number;
};

export const portalTools: readonly PortalTool[] = [
  {id:"system-status",title:"Systeemstatus",description:"AjaxPro-systemen en automatiseringen.",href:"/club/tools?view=system-status",section:"admin",external:false,requiredPermission:permissions.staffAccess,order:0},
  {id:"player-registry",title:"Spelersbeheer",description:"Beheer spelersgegevens, selectie en contractinformatie.",href:"/club/tools/player-registry",section:"admin",external:false,requiredPermission:permissions.playerRegistryManage,order:5},
  {id:"tactics",title:"Tactiekbord",description:"Wedstrijdideeën uitwerken.",href:"https://ajaxpro-tactics-board.vercel.app",section:"team",external:true,requiredPermission:permissions.toolsTactics,order:10},
  {id:"screenshot",title:"Screenshot Editor",description:"Screenshots voor publicaties.",href:"https://screenshot-bewerker.vercel.app",section:"team",external:true,requiredPermission:permissions.toolsScreenshot,order:20},
  {id:"socials",title:"Socials",description:"AjaxPro formats maken.",href:"/club/tools/socials",section:"team",external:false,requiredPermission:permissions.toolsSocials,order:30},
  {id:"podcast",title:"Podcastmeldingen",description:"Café- en Matchday-meldingen beheren.",href:"/club/tools?view=podcast",section:"admin",external:false,requiredPermission:permissions.toolsSocials,order:25},
  {id:"content-hub",title:"Content Hub",description:"Social-content plannen.",href:"/club/tools/content-hub",section:"team",external:false,requiredPermission:permissions.toolsSocials,order:40},
  {id:"jeugddossiers-admin",title:"Jeugddossiers beheren",description:"Dossierupdates controleren en publiceren.",href:"/club/tools/jeugddossiers",section:"admin",external:false,requiredPermission:permissions.jeugddossiersManage,order:20},
  {id:"motm-admin",title:"MOTM-stemmingen beheren",description:"Man of the Match beheren.",href:"/club/motm/beheer",section:"admin",external:false,requiredPermission:permissions.motmManage,order:10},
];

const sectionOrder:Record<ToolSection,number>={team:0,admin:1};
export const toolsForSession = (session: Session) => portalTools.filter(tool => !tool.requiredPermission || sessionHasPermission(session,tool.requiredPermission)).sort((a,b)=>sectionOrder[a.section]-sectionOrder[b.section]||a.order-b.order);
export const teamToolsForSession = (session: Session) => toolsForSession(session).filter(tool => tool.section === "team");
export const adminToolsForSession = (session: Session) => toolsForSession(session).filter(tool => tool.section === "admin");
export const clubIntroForSession = (session: Session) => {
  if(sessionHasPermission(session,permissions.motmManage))return "Stem mee, open je AjaxPro-tools en beheer de Man of the Match.";
  if(toolsForSession(session).length)return "Stem mee en open je AjaxPro-tools.";
  return "Stem op de Man of the Match en bekijk de uitslagen.";
};
export const sectionTitles: Record<ToolSection,string>={team:"Analistentools",admin:"Beheer"};
export const renderToolSections = (tools: readonly PortalTool[]) => (["team","admin"] as const).map(section=>{
  const items=tools.filter(tool=>tool.section===section);if(!items.length)return "";
  const rows=items.map(tool=>`<a class="tool-card tool-card--${esc(tool.id)}" href="${esc(tool.href)}"${tool.external?' target="_blank" rel="noreferrer"':""}><span class="tool-card__icon" aria-hidden="true"></span><span class="tool-card__copy"><strong>${esc(tool.title)}</strong><small>${esc(tool.description)}</small>${tool.status?`<em>${esc(tool.status)}</em>`:""}</span><b>${tool.external?"Open extern ↗":"Open →"}</b></a>`).join("");
  return `<section class="tool-section tool-section--${section}"><div class="section-heading"><h2>${sectionTitles[section]}</h2></div><div class="tool-grid">${rows}</div></section>`;
}).join("");
export const renderToolsGrid = (tools: readonly PortalTool[]) => `<section class="tool-section"><div class="tool-grid">${tools.map(tool=>`<a class="tool-card tool-card--${esc(tool.id)}" href="${esc(tool.href)}"${tool.external?' target="_blank" rel="noreferrer"':""}><span class="tool-card__icon" aria-hidden="true"></span><span class="tool-card__copy"><strong>${esc(tool.title)}</strong><small>${esc(tool.description)}</small></span><b>${tool.external?"Open extern ↗":"Open →"}</b></a>`).join("")}</div></section>`;
