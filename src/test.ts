// Set flag to prevent server from listening to stdin during imports
process.argv.push('--test-only');

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readDeals, writeDeals } from './data.js';
import { getDealHandler, updateDealStageHandler, listStalledDealsHandler } from './server.js';
import { Deal } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEALS_FILE = path.resolve(__dirname, '../deals.json');

// Helper to assert condition
function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

// Backup original deals
const originalDeals = readDeals();
console.log('Backing up deals.json data...');

try {
  // Test 1: get_deal matching logic
  console.log('\nRunning tests for get_deal...');
  
  // Exact match
  const resExact = await getDealHandler({ company_name: 'Acme Corp' });
  const exactDeal = JSON.parse(resExact.content[0].text);
  assert(exactDeal.company === 'Acme Corp', 'Exact match should return Acme Corp');
  assert(exactDeal.days_in_stage !== undefined, 'days_in_stage should be computed');

  // Case-insensitive match
  const resCase = await getDealHandler({ company_name: 'acme corp' });
  const caseDeal = JSON.parse(resCase.content[0].text);
  assert(caseDeal.company === 'Acme Corp', 'Case-insensitive match should return Acme Corp');

  // Partial match
  const resPartial = await getDealHandler({ company_name: 'Bright' });
  const partialDeal = JSON.parse(resPartial.content[0].text);
  assert(partialDeal.company === 'Bright Labs', 'Partial match should return Bright Labs');

  // No match
  const resNone = await getDealHandler({ company_name: 'Nonexistent Corp' });
  const noneResult = JSON.parse(resNone.content[0].text);
  assert(noneResult.error !== undefined, 'No match should return an error object');
  console.log('✓ get_deal tests passed successfully');

  // Test 2: update_deal_stage logic
  console.log('\nRunning tests for update_deal_stage...');

  // Valid update
  const resUpdate = await updateDealStageHandler({ company_name: 'Acme Corp', new_stage: 'Closed Won' });
  const updateResult = JSON.parse(resUpdate.content[0].text);
  assert(updateResult.success === true, 'Update should succeed');
  assert(updateResult.old_stage === 'Negotiation', 'Old stage should be Negotiation');
  assert(updateResult.new_stage === 'Closed Won', 'New stage should be Closed Won');

  // Verify file write and last_stage_change update
  const updatedDeals = readDeals();
  const acme = updatedDeals.find(d => d.company === 'Acme Corp')!;
  assert(acme.stage === 'Closed Won', 'Stage should be updated in the file');
  const todayStr = new Date().toISOString().split('T')[0];
  assert(acme.last_stage_change === todayStr, 'last_stage_change should be updated to today');

  // Verify days_in_stage is NOT stored in deals.json
  const rawFile = fs.readFileSync(DEALS_FILE, 'utf-8');
  assert(!rawFile.includes('days_in_stage'), 'days_in_stage should not be written to JSON file');

  // Invalid stage update
  const resInvalidStage = await updateDealStageHandler({ company_name: 'Acme Corp', new_stage: 'Super Stage' });
  const invalidStageResult = JSON.parse(resInvalidStage.content[0].text);
  assert(invalidStageResult.success === false, 'Invalid stage update should fail');
  assert(invalidStageResult.error.includes('Invalid stage'), 'Should return invalid stage error');

  // Unknown company update
  const resUnknownCompany = await updateDealStageHandler({ company_name: 'XYZ Corp', new_stage: 'Proposal' });
  const unknownCompanyResult = JSON.parse(resUnknownCompany.content[0].text);
  assert(unknownCompanyResult.success === false, 'Unknown company update should fail');
  assert(unknownCompanyResult.error.includes('No deal found'), 'Should return not found error');
  console.log('✓ update_deal_stage tests passed successfully');

  // Test 3: list_stalled_deals logic
  console.log('\nRunning tests for list_stalled_deals...');

  // Reset data first to ensure clean state for stalled test
  writeDeals(originalDeals);

  // Above threshold (e.g. 30 days)
  const resStalled30 = await listStalledDealsHandler({ days: 30 });
  const stalled30Result = JSON.parse(resStalled30.content[0].text);
  assert(stalled30Result.threshold_days === 30, 'Threshold should be 30');
  assert(stalled30Result.count === 3, 'Should find 3 stalled deals (Acme Corp, Bright Labs, Cascade Fin)');
  
  // Verify Closed Won / Closed Lost are excluded
  // Echo Solutions is Closed Won and last stage change was 2026-04-20 (stuck > 30 days but closed)
  const hasEcho = stalled30Result.stalled_deals.some((d: any) => d.company === 'Echo Solutions');
  assert(!hasEcho, 'Closed Won deals must be excluded from stalled list');
  
  // Verify order (worst first)
  const daysStuckArray = stalled30Result.stalled_deals.map((d: any) => d.days_stuck);
  assert(daysStuckArray[0] >= daysStuckArray[1] && daysStuckArray[1] >= daysStuckArray[2], 'Stalled list should be ranked descending');

  // Below threshold / high threshold (e.g. 60 days) where count should be 0
  const resStalled60 = await listStalledDealsHandler({ days: 60 });
  const stalled60Result = JSON.parse(resStalled60.content[0].text);
  assert(stalled60Result.count === 0, 'Should return 0 stalled deals for 60 days threshold');
  
  console.log('✓ list_stalled_deals tests passed successfully');

  console.log('\nAll test runs passed successfully! Green light.');

} catch (error) {
  console.error('\n❌ Test failed with error:', error);
  process.exit(1);
} finally {
  // Restore original deals
  console.log('\nRestoring original deals.json data...');
  writeDeals(originalDeals);
}
