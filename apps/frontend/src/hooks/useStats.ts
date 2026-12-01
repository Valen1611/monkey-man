import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { statsService } from '../services/statsService';

export function useMonthlyExpenses(months = 6) {
    return useQuery({
        queryKey: ['monthlyExpenses', months],
        queryFn: () => statsService.getMonthlyExpenses(months),
        placeholderData: keepPreviousData
    });
}

export function useBudgetHistory(months = 6) {
    return useQuery({
        queryKey: ['budgetHistory', months],
        queryFn: () => statsService.getBudgetHistory(months),
        placeholderData: keepPreviousData
    });
}
