import { Schema } from "../types.js";

export function validate(data: any, schema?: Schema) {
    if (!schema) return;

    for (const key in schema) {
        const config = schema[key];
        const value = data[key];

        if (config.required && (value === undefined || value === null)) {
            throw new Error(`Alan zorunlu: ${key}`);
        }

        if (value !== undefined && value !== null) {
            const actualType = Array.isArray(value) ? "array" : typeof value;
            if (config.type === "date") {
                if (isNaN(Date.parse(value))) {
                    throw new Error(`Geçersiz tarih formatı: ${key}`);
                }
            } else if (actualType !== config.type) {
                throw new Error(
                    `Tip hatası: ${key} alanı '${config.type}' bekliyor, ancak '${actualType}' geldi`,
                );
            }
        }
    }
}

export function applyDefaults<T>(data: any, schema?: Schema): T {
    if (!schema) return data;
    const result = { ...data };

    for (const key in schema) {
        const config = schema[key];
        if (
            (result[key] === undefined || result[key] === null) &&
            config.default !== undefined
        ) {
            result[key] =
                typeof config.default === "function"
                    ? config.default()
                    : config.default;
        }
    }

    return result as T;
}

export class CollectionManager {
    static createItem(data: any, schema?: Schema) {
        const newItem = {
            _id: crypto.randomUUID(),
            ...data,
        };

        validate(newItem, schema);
        return applyDefaults(newItem, schema);
    }

    static updateItem(id: string, currentItem: any, updateData: any, schema?: Schema) {
        const updatedItem = {
            ...currentItem,
            ...updateData,
            _id: id,
        };

        validate(updatedItem, schema);
        return updatedItem;
    }

    static matches(item: any, query: any): boolean {
        if (!query || Object.keys(query).length === 0) return true;
        return Object.entries(query).every(([key, value]) => item[key] === value);
    }
}
