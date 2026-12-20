import schema from './schema.json';
import type {User} from './auth';
const admin=(u:User)=>u.role==='Administrator';
const coordinator=(u:User)=>admin(u)||u.role==='Relief Coordinator';
export type Field={type:string;required:boolean;ref:string|null;default:string|null;unique:boolean;choices:string[]};
export const tables=schema as Record<string,{fields:Record<string,Field>;uniques:string[][]}>;
export const title=(s:string)=>s.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const publicTables=['disasters','affected_areas','relief_camps','resources','resource_categories','warehouses'];
export function canRead(u:User,t:string){return admin(u)||coordinator(u)&&t!=='users'||publicTables.includes(t)||(['NGO Representative','Affected Citizen'].includes(u.role)&&['resource_requests','request_items','distributions','distribution_items'].includes(t))||u.role==='NGO Representative'&&['organizations','inventory','donors','donations','donation_items'].includes(t)||u.role==='Volunteer'&&t==='volunteer_assignments';}
export function canWrite(u:User,t:string){return admin(u)&&!['roles','users','inventory_transactions','audit_logs','distributions','distribution_items','inventory','camp_inventory','resource_requests','request_items','donations','donation_items','volunteer_assignments'].includes(t)||coordinator(u)&&['disasters','affected_areas','relief_camps','beneficiaries','warehouses','resources','resource_categories'].includes(t)||u.role==='NGO Representative'&&t==='donors';}
export function scope(u:User,t:string){if(coordinator(u))return 'TRUE';const id=Number(u.id), org=Number(u.organization_id??0);
 const request=`SELECT id FROM resource_requests WHERE requester_id=${id}`;
 const donation=`SELECT id FROM donations WHERE organization_id=${org}`;
 if(t==='resource_requests')return `requester_id=${id}`;
 if(t==='request_items')return `request_id IN (${request})`;
 if(t==='distributions')return `request_id IN (${request})`;
 if(t==='distribution_items')return `distribution_id IN (SELECT id FROM distributions WHERE request_id IN (${request}))`;
 if(t==='volunteer_assignments')return `volunteer_id IN (SELECT id FROM volunteers WHERE user_id=${id})`;
 if(t==='inventory')return `warehouse_id IN (SELECT id FROM warehouses WHERE organization_id=${org})`;
 if(t==='donations')return `organization_id=${org}`;
 if(t==='donation_items')return `donation_id IN (${donation})`;
 if(t==='donors')return `id IN (SELECT donor_id FROM donations WHERE organization_id=${org})`;
 return 'TRUE';
}
