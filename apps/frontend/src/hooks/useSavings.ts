import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { savingsService } from '../services/savingsService';
import { transactionService } from '../services/transactionService';

/** Everything a savings change can affect: savings views, wallets, the log and stats. */
function useInvalidateSavings() {
    const qc = useQueryClient();
    return () => {
        for (const key of ['savings', 'wallets', 'transactions', 'monthlyExpenses', 'budgetHistory', 'monthlySummary', 'budgets']) {
            qc.invalidateQueries({ queryKey: [key] });
        }
    };
}

export function useSavingsOverview() {
    return useQuery({ queryKey: ['savings', 'overview'], queryFn: savingsService.overview });
}

export function useSavingsAccount(id: string | undefined) {
    return useQuery({
        queryKey: ['savings', 'account', id],
        queryFn: () => savingsService.account(id!),
        enabled: Boolean(id),
    });
}

export function useUnallocatedSavings() {
    return useQuery({ queryKey: ['savings', 'unallocated'], queryFn: savingsService.unallocated });
}

export function useSavingsStats(months: number) {
    return useQuery({
        queryKey: ['savings', 'stats', months],
        queryFn: () => savingsService.stats(months),
        placeholderData: keepPreviousData,
    });
}

function useSavingsMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
    const invalidate = useInvalidateSavings();
    return useMutation({ mutationFn: fn, onSuccess: invalidate });
}

export const useCreateSavingsAccount = () => useSavingsMutation(savingsService.createAccount);
export const useUpdateSavingsAccount = () => useSavingsMutation(savingsService.updateAccount);
export const useDeleteSavingsAccount = () => useSavingsMutation(savingsService.deleteAccount);
export const useSavingsTransfer = () => useSavingsMutation(savingsService.transfer);
export const useAddSavingsMovement = () => useSavingsMutation(savingsService.addMovement);
export const useDeleteSavingsMovement = () => useSavingsMutation(savingsService.deleteMovement);
export const useAddTrade = () => useSavingsMutation(savingsService.addTrade);
export const useDeleteTrade = () => useSavingsMutation(savingsService.deleteTrade);
export const useSetQuote = () => useSavingsMutation(savingsService.setQuote);

/** Assigns an unallocated SAVINGS transaction to an account (and detaches it from any legacy savings wallet). */
export const useAllocateSavings = () =>
    useSavingsMutation(({ transactionId, accountId }: { transactionId: string; accountId: string }) =>
        transactionService.updateTransaction(transactionId, { savingsAccountId: accountId, toWalletId: null })
    );

/** Deletes a wallet ↔ savings transaction (reverts the wallet balance). */
export const useDeleteSavingsTransaction = () => useSavingsMutation((id: string) => transactionService.deleteTransaction(id));
