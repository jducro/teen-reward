<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class HistoryRequest extends FormRequest
{
    public const int PER_PAGE = 20;

    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'cursor' => ['nullable', 'string'],
            'teen_id' => ['nullable', 'integer', Rule::exists('users', 'id')->where('role', 'teen')],
        ];
    }

    /**
     * Whose history to return, or null for everyone's. Teens only ever see their own.
     */
    public function historyUserId(): ?int
    {
        if ($this->user()->role !== 'parent') {
            return $this->user()->id;
        }

        return $this->filled('teen_id') ? $this->integer('teen_id') : null;
    }
}
