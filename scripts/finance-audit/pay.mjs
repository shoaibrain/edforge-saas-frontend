#!/usr/bin/env node
/** Phase A3: record payments for billed invoices with the seed's payment step (cash, eSewa, Khalti, bank; some partial). */
import { createSeed } from '../test-seed/run.mjs'
import { client } from './lib.mjs'
const api = await client('admin')
await createSeed({ api, dryRun: false, log: (m) => console.error(m) }).run(['payments'])
