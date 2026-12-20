import {PrismaClient} from '@prisma/client';
const globalDb=globalThis as unknown as {prisma?:PrismaClient};
export const db=globalDb.prisma??new PrismaClient();
if(process.env.NODE_ENV!=='production')globalDb.prisma=db;
export const json=(data:unknown,status=200)=>new Response(JSON.stringify(data,(_,v)=>typeof v==='bigint'?Number(v):v),{status,headers:{'Content-Type':'application/json'}});
