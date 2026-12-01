"use client"

import { useState } from "react";
import { useCategories, useCreateCategory, useUpdateCategory, useDeleteCategory, Category } from "@/src/hooks/useCategories";

export default function CategoriesPage() {
    const { data: categories = [], isLoading } = useCategories();
    const createMutation = useCreateCategory();
    const updateMutation = useUpdateCategory();
    const deleteMutation = useDeleteCategory();

    const [isAdding, setIsAdding] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [confirmingId, setConfirmingId] = useState<string | null>(null);

    // Form state
    const [name, setName] = useState("");
    const [color, setColor] = useState("#808080");
    const [group, setGroup] = useState("VARIABLE");

    const resetForm = () => {
        setName("");
        setColor("#808080");
        setGroup("VARIABLE");
        setIsAdding(false);
        setEditingId(null);
    };

    const handleEdit = (category: Category) => {
        setEditingId(category.id);
        setName(category.name);
        setColor(category.color);
        setGroup(category.group);
        setIsAdding(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!name) return;

        if (editingId) {
            updateMutation.mutate({
                id: editingId,
                name,
                color,
                group
            }, {
                onSuccess: resetForm
            });
        } else {
            createMutation.mutate({
                name,
                color,
                group
            }, {
                onSuccess: resetForm
            });
        }
    };

    const handleDelete = (category: Category) => {
        deleteMutation.mutate(category.id, {
            onSettled: () => setConfirmingId(null),
        });
    };

    const error = createMutation.error || updateMutation.error || deleteMutation.error;

    if (isLoading) {
        return <div className="text-center mt-10">Loading...</div>;
    }

    return (
        <div className="flex-1 p-4 mt-8 w-full max-w-lg mx-auto">
            {/* Header / Add Button */}
            <div className="mb-8 p-6 rounded-2xl bg-surface aero-xl flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-700">Categories</h2>
                <button 
                    onClick={() => {
                        if (isAdding) resetForm();
                        else {
                            resetForm();
                            setIsAdding(true);
                        }
                    }}
                    className={`w-12 h-12 flex items-center justify-center rounded-xl bg-surface transition-all duration-300 ${isAdding ? 'aero-in-lg text-blue-500 scale-95' : 'aero text-gray-700'} text-2xl font-light outline-none`}
                >
                    {isAdding ? '×' : '+'}
                </button>
            </div>

            {error && (
                <div className="mb-4 p-3 rounded-xl text-sm text-red-600 bg-surface aero-in">
                    {error.message}
                </div>
            )}

            {/* Form */}
            {isAdding && (
                <form onSubmit={handleSubmit} className="mb-8 p-6 rounded-2xl bg-surface aero-xl flex flex-col gap-4">
                    <h3 className="text-lg font-bold text-gray-600 mb-2">{editingId ? 'Edit Category' : 'New Category'}</h3>
                    <div className="flex gap-4">
                        <input 
                            type="text" 
                            placeholder="Category Name" 
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="flex-1 p-3 text-sm rounded-xl bg-surface aero-in outline-none text-gray-700"
                            required
                        />
                        <input 
                            type="color" 
                            value={color}
                            onChange={(e) => setColor(e.target.value)}
                            className="w-12 h-12 p-1 rounded-xl bg-surface aero outline-none cursor-pointer"
                        />
                    </div>
                    <select 
                        value={group} 
                        onChange={(e) => setGroup(e.target.value)}
                        className="w-full p-3 text-sm rounded-xl bg-surface aero outline-none text-gray-700 font-semibold appearance-none"
                    >
                        <option value="INCOME">Income</option>
                        <option value="FIXED">Fixed Expense</option>
                        <option value="VARIABLE">Variable Expense</option>
                        <option value="SAVINGS">Savings</option>
                    </select>
                    <button 
                        type="submit"
                        disabled={createMutation.isPending || updateMutation.isPending}
                        className="mt-2 w-full p-4 rounded-xl font-bold aero-primary transition-colors disabled:opacity-50"
                    >
                        {editingId ? 'Save Changes' : 'Create Category'}
                    </button>
                </form>
            )}

            {/* List */}
            <div className="p-6 rounded-2xl bg-surface aero-xl flex flex-col gap-6">
                {['INCOME', 'FIXED', 'VARIABLE', 'SAVINGS'].map(groupName => {
                    const groupCategories = categories.filter(c => c.group === groupName && c.name.toLowerCase() !== 'internal transfer');
                    if (groupCategories.length === 0) return null;

                    return (
                        <div key={groupName} className="flex flex-col gap-3">
                            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider ml-2">{groupName}</h3>
                            {groupCategories.map(category => (
                                <div key={category.id} className="flex justify-between items-center gap-3 p-4 rounded-2xl bg-surface aero group-item">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-4 h-4 shrink-0 rounded-full shadow-[inset_2px_2px_4px_rgba(0,0,0,0.2)]" style={{ backgroundColor: category.color }} />
                                        <div className="min-w-0">
                                            <span className="block font-semibold text-gray-700">{category.name}</span>
                                            {confirmingId === category.id && (
                                                <span className="block text-xs text-gray-500">
                                                    Its transactions become uncategorized and its budgets are deleted.
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    {confirmingId === category.id ? (
                                        // Cancel takes Delete's spot, so a double click can't confirm by accident
                                        <div
                                            className="flex gap-2 shrink-0"
                                            onKeyDown={(e) => {
                                                if (e.key === "Escape" && !deleteMutation.isPending) setConfirmingId(null);
                                            }}
                                        >
                                            <button
                                                onClick={() => handleDelete(category)}
                                                disabled={deleteMutation.isPending}
                                                className="px-3 py-1 text-xs font-medium rounded-xl aero-danger transition-all disabled:opacity-50"
                                            >
                                                {deleteMutation.isPending ? "Deleting..." : "Confirm"}
                                            </button>
                                            <button
                                                autoFocus
                                                onClick={() => setConfirmingId(null)}
                                                disabled={deleteMutation.isPending}
                                                className="px-3 py-1 text-xs font-medium rounded-xl text-gray-600 bg-surface aero-sm transition-all disabled:opacity-50"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex gap-2 shrink-0">
                                            <button
                                                onClick={() => handleEdit(category)}
                                                className="px-3 py-1 text-xs font-medium rounded-xl text-blue-500 bg-surface aero-sm transition-all"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                onClick={() => setConfirmingId(category.id)}
                                                disabled={deleteMutation.isPending}
                                                className="px-3 py-1 text-xs font-medium rounded-xl text-red-500 bg-surface aero-sm transition-all disabled:opacity-50"
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
