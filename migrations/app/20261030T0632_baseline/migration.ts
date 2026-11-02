#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/137f984a274d8fb871ecc348c5d83fed934ccfef94f07cf9a78255ad7566519b/contract';
import endContract from '../../snapshots/137f984a274d8fb871ecc348c5d83fed934ccfef94f07cf9a78255ad7566519b/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  foreignKey,
  primaryKey,
  sql,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'Account',
        columns: [
          col('account_code', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('account_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('created_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('currency', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('type', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['account_id'])],
      }),
      this.createTable({
        table: 'Transaction',
        columns: [
          col('created_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('description', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('status', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('transaction_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['transaction_id'])],
      }),
      this.createTable({
        table: 'postings',
        columns: [
          col('amount_cents', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/bigint@1' },
          }),
          col('direction', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('posting_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('transaction_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['posting_id']),
          foreignKey(['transaction_id'], 'Transaction', ['transaction_id'], {
            onDelete: 'restrict',
            onUpdate: 'cascade',
          }),
        ],
      }),
      this.createIndex({
        table: 'postings',
        index: 'postings_transaction_id_idx_d55c89e2',
        columns: ['transaction_id'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
