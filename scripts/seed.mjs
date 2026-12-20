import {PrismaClient} from '@prisma/client';
import {readFileSync} from 'node:fs';
import bcrypt from 'bcryptjs';
const db=new PrismaClient();
try {
 const existing=await db.$queryRawUnsafe('SELECT COUNT(*)::int n FROM roles');
 if(existing[0].n) throw Error('Database already seeded; use a fresh database.');
 const hash=await bcrypt.hash('ReliefDemo123!',12);
 const sql=readFileSync(new URL('../sql/seed.sql',import.meta.url),'utf8').replace(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g,()=>hash);
 // Seed file consists of single-line SQL statements; all run in one transaction.
 await db.$transaction(async tx=>{for(const line of sql.split('\n').filter(x=>x.trim()&&!x.startsWith('--'))) await tx.$executeRawUnsafe(line);},{timeout:120000});
 console.log('Seed complete.');
} finally {await db.$disconnect();}
