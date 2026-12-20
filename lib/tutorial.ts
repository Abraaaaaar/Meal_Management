import type {Role} from './household';

export const householdPages = [
  {tab: 'dashboard', hash: 'overview'},
  {tab: 'members', hash: 'members'},
  {tab: 'expenses', hash: 'groceries'},
  {tab: 'meals', hash: 'meals'},
  {tab: 'archives', hash: 'archive'},
  {tab: 'settings', hash: 'settings'},
] as const;
export type HouseholdTab = typeof householdPages[number]['tab'];

export function tabFromHash(hash: string): HouseholdTab {
  return householdPages.find(page => '#' + page.hash === hash)?.tab ?? 'dashboard';
}
export function hashForTab(tab: string) {
  return '#' + (householdPages.find(page => page.tab === tab)?.hash ?? 'overview');
}

export function tutorialSteps(role: Role) {
  const canManage = role !== 'spectator';
  return [
    {tab: 'dashboard', page: 'Overview', heading: 'Welcome to your Household!',
      body: 'This is your main dashboard. Here you can track the live Available Balance and see the dynamic Cost Per Meal in real-time.'},
    {tab: 'members', page: 'Members', heading: 'Manage Roommates & Finances',
      body: 'Here you can see everyone in the house. Track how much money each person has deposited and view their individual meal counts for the month.'},
    {tab: 'expenses', page: 'Groceries', heading: 'Track Shared Expenses',
      body: canManage
        ? 'Did someone go shopping? Log daily grocery expenses here. It will automatically deduct from the treasury so the math is always perfect.'
        : 'See the shared grocery ledger here. Expenses recorded by your admins automatically deduct from the treasury and update the meal rate.'},
    {tab: 'meals', page: 'Meals', heading: 'The Daily Roster',
      body: canManage
        ? "Simply check the boxes for who is eating Lunch and Dinner each day. The system will automatically calculate everyone's end-of-month settlement based on this."
        : "View who is eating Lunch and Dinner each day. Your admins save the roster, and the system uses the recorded meals to calculate everyone's end-of-month settlement."},
    {tab: 'archives', page: 'Archive', heading: 'Historical Data',
      body: role === 'owner'
        ? "At the end of the month, reset the system. All previous months' data will be safely stored here for your reference."
        : 'When the Main Admin closes a month, its records are saved here. Browse previous months to see their meals, expenses, and final settlements.'},
    {tab: 'settings', page: 'Settings', heading: 'Household Control',
      body: role === 'owner'
        ? 'Manage your invite codes, promote Sub-Admins, and control your household settings here. You are all set!'
        : role === 'manager' ? 'View your profile and generate or copy household invite codes here. Your Main Admin manages user roles and account removal. You are all set!' : 'View your account, household role, and linked member profile here. Your admins manage invitations; the Main Admin manages roles. You are all set!'},
  ] as const;
}
