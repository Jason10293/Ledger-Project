#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/152125d57d1f40791512f3bee2731ba5d1036e0528fcb61ba0daabd2d487f1a3/contract';
import startContract from '../../snapshots/152125d57d1f40791512f3bee2731ba5d1036e0528fcb61ba0daabd2d487f1a3/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/6d3eb7d402c74a6803726b393471a939f8e4e0757d76a1e263d8b7e5b64e2a7e/contract';
import endContract from '../../snapshots/6d3eb7d402c74a6803726b393471a939f8e4e0757d76a1e263d8b7e5b64e2a7e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'Match',
        columns: [
          col('game_version', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('imported_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('match_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('timeline_json', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['match_id'])],
      }),
      this.recreateTable({
        tableName: 'Account',
        contractTable: {
          columns: [
            {
              name: 'account_code',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'account_id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'created_at',
              typeSql: 'TEXT',
              default: { kind: 'function', expression: sql`now()` },
              codecRef: { codecId: 'sqlite/datetime@1' },
              nullable: false,
            },
            {
              name: 'currency',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'match_id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'name',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'participant_id',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: true,
            },
            {
              name: 'type',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
          ],
          primaryKey: { columns: ['account_id'] },
          uniques: [],
          foreignKeys: [
            { columns: ['match_id'], references: { table: 'Match', columns: ['match_id'] } },
          ],
        },
        schemaColumnNames: ['account_code', 'account_id', 'created_at', 'currency', 'name', 'type'],
        indexes: [{ name: 'Account_match_id_idx_105a9a80', columns: ['match_id'] }],
        summary:
          'Recreates table Account to apply schema changes: database/Account/foreign-key:match_id->.Match(match_id); database/Account/column:match_id; database/Account/column:participant_id',
        postchecks: [
          {
            description: 'verify "match_id" nullability on "Account"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Account') WHERE name = 'match_id' AND "notnull" = 0`,
          },
          {
            description: 'verify "participant_id" nullability on "Account"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Account') WHERE name = 'participant_id' AND "notnull" = 0`,
          },
          {
            description: 'verify foreign key (match_id) → Match(match_id) on "Account"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_foreign_key_list('Account') f WHERE f."table" = 'Match' AND f.on_delete = 'NO ACTION' AND f.on_update = 'NO ACTION' GROUP BY f.id HAVING COUNT(*) = 1 AND SUM(CASE WHEN (f."from", f."to") IN (('match_id', 'match_id')) THEN 1 ELSE 0 END) = 1)`,
          },
          {
            description: 'verify "Account" has exactly 1 foreign keys',
            sql: "SELECT (SELECT COUNT(DISTINCT id) FROM pragma_foreign_key_list('Account')) = 1",
          },
        ],
        operationClass: 'widening',
      }),
      this.recreateTable({
        tableName: 'Transaction',
        contractTable: {
          columns: [
            {
              name: 'created_at',
              typeSql: 'TEXT',
              default: { kind: 'function', expression: sql`now()` },
              codecRef: { codecId: 'sqlite/datetime@1' },
              nullable: false,
            },
            {
              name: 'description',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'event_type',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'game_timestamp_ms',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: true,
            },
            {
              name: 'match_id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'status',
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
          primaryKey: { columns: ['transaction_id'] },
          uniques: [],
          foreignKeys: [
            { columns: ['match_id'], references: { table: 'Match', columns: ['match_id'] } },
          ],
        },
        schemaColumnNames: ['created_at', 'description', 'status', 'transaction_id'],
        indexes: [
          {
            name: 'Transaction_match_id_game_timestamp_ms_idx_f934d336',
            columns: ['match_id', 'game_timestamp_ms'],
          },
          { name: 'Transaction_match_id_idx_105a9a80', columns: ['match_id'] },
        ],
        summary:
          'Recreates table Transaction to apply schema changes: database/Transaction/foreign-key:match_id->.Match(match_id); database/Transaction/column:event_type; database/Transaction/column:game_timestamp_ms; database/Transaction/column:match_id',
        postchecks: [
          {
            description: 'verify "event_type" nullability on "Transaction"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Transaction') WHERE name = 'event_type' AND "notnull" = 0`,
          },
          {
            description: 'verify "game_timestamp_ms" nullability on "Transaction"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Transaction') WHERE name = 'game_timestamp_ms' AND "notnull" = 0`,
          },
          {
            description: 'verify "match_id" nullability on "Transaction"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Transaction') WHERE name = 'match_id' AND "notnull" = 0`,
          },
          {
            description: 'verify foreign key (match_id) → Match(match_id) on "Transaction"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_foreign_key_list('Transaction') f WHERE f."table" = 'Match' AND f.on_delete = 'NO ACTION' AND f.on_update = 'NO ACTION' GROUP BY f.id HAVING COUNT(*) = 1 AND SUM(CASE WHEN (f."from", f."to") IN (('match_id', 'match_id')) THEN 1 ELSE 0 END) = 1)`,
          },
          {
            description: 'verify "Transaction" has exactly 1 foreign keys',
            sql: "SELECT (SELECT COUNT(DISTINCT id) FROM pragma_foreign_key_list('Transaction')) = 1",
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
