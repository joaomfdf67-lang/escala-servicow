import { localConfiguration } from "./local-config.js";
import { migrateRoles } from "./role-migration.js";

const result = await migrateRoles(localConfiguration());
console.log(result.alreadyApplied ? "Migração de perfis já aplicada." : "Migração de perfis concluída.");
console.log(`Backup anterior à migração: ${result.backupDirectory}`);
