#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/137f984a274d8fb871ecc348c5d83fed934ccfef94f07cf9a78255ad7566519b/contract';
import startContract from '../../snapshots/137f984a274d8fb871ecc348c5d83fed934ccfef94f07cf9a78255ad7566519b/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/152125d57d1f40791512f3bee2731ba5d1036e0528fcb61ba0daabd2d487f1a3/contract';
import endContract from '../../snapshots/152125d57d1f40791512f3bee2731ba5d1036e0528fcb61ba0daabd2d487f1a3/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.recreateTable({
        tableName: 'postings',
        contractTable: {
          columns: [
            {
              name: 'account_id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'amount_cents',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/bigint@1' },
              nullable: false,
            },
            {
              name: 'direction',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'posting_id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'transaction_id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
          ],
          primaryKey: { columns: ['posting_id'] },
          uniques: [],
          foreignKeys: [
            {
              columns: ['account_id'],
              references: { table: 'Account', columns: ['account_id'] },
            },
            {
              columns: ['transaction_id'],
              references: { table: 'Transaction', columns: ['transaction_id'] },
              onDelete: 'restrict',
              onUpdate: 'cascade',
            },
          ],
        },
        schemaColumnNames: ['amount_cents', 'direction', 'posting_id', 'transaction_id'],
        indexes: [
          { name: 'postings_account_id_idx_3b48271c', columns: ['account_id'] },
          { name: 'postings_transaction_id_idx_d55c89e2', columns: ['transaction_id'] },
        ],
        summary:
          'Recreates table postings to apply schema changes: database/postings/column:account_id; database/postings/foreign-key:account_id->.Account(account_id)',
        postchecks: [
          {
            description: 'verify "account_id" nullability on "postings"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('postings') WHERE name = 'account_id' AND "notnull" = 1`,
            requiredColumn: { column: 'account_id', reason: 'newField' },
          },
          {
            description: 'verify foreign key (account_id) → Account(account_id) on "postings"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_foreign_key_list('postings') f WHERE f."table" = 'Account' AND f.on_delete = 'NO ACTION' AND f.on_update = 'NO ACTION' GROUP BY f.id HAVING COUNT(*) = 1 AND SUM(CASE WHEN (f."from", f."to") IN (('account_id', 'account_id')) THEN 1 ELSE 0 END) = 1)`,
          },
          {
            description:
              'verify foreign key (transaction_id) → Transaction(transaction_id) on "postings"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_foreign_key_list('postings') f WHERE f."table" = 'Transaction' AND f.on_delete = 'RESTRICT' AND f.on_update = 'CASCADE' GROUP BY f.id HAVING COUNT(*) = 1 AND SUM(CASE WHEN (f."from", f."to") IN (('transaction_id', 'transaction_id')) THEN 1 ELSE 0 END) = 1)`,
          },
          {
            description: 'verify "postings" has exactly 2 foreign keys',
            sql: "SELECT (SELECT COUNT(DISTINCT id) FROM pragma_foreign_key_list('postings')) = 2",
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
