import { Logger } from "@nestjs/common";
import {
  AuthenticationCreds,
  AuthenticationState,
  BufferJSON,
  initAuthCreds,
  proto,
  SignalDataSet,
  SignalDataTypeMap,
} from "@whiskeysockets/baileys";
import { SupabaseService } from "@shared/database/supabase/supabase.service";

const reviveBuffer = (data: unknown): any => {
  const parsed = JSON.parse(JSON.stringify(data), BufferJSON.reviver);
  const convertUint8ToBuffer = (obj: any): any => {
    if (obj instanceof Uint8Array && !Buffer.isBuffer(obj)) {
      return Buffer.from(obj);
    }
    if (Array.isArray(obj)) {
      return obj.map(convertUint8ToBuffer);
    }
    if (obj && typeof obj === "object") {
      for (const k of Object.keys(obj)) {
        obj[k] = convertUint8ToBuffer(obj[k]);
      }
    }
    return obj;
  };
  return convertUint8ToBuffer(parsed);
};

/**
 * Adaptador de estado de autenticación de Baileys respaldado 100% por Supabase (PostgreSQL).
 * Reemplaza por completo useMultiFileAuthState evitando archivos locales efímeros.
 * Utiliza BufferJSON de Baileys para preservar la integridad binaria de las llaves Signal.
 */
export class SupabaseAuthStateAdapter {
  private static readonly logger = new Logger(SupabaseAuthStateAdapter.name);

  public static async create(
    supabaseService: SupabaseService,
    sessionKey: string
  ): Promise<{
    state: AuthenticationState;
    saveCreds: () => Promise<void>;
    clearAuthData: () => Promise<void>;
  }> {
    const client = supabaseService.getClient();

    // 1. Cargar credenciales existentes o inicializar nuevas
    const { data: existingCredsRow, error: fetchError } = await client
      .from("baileys_auth_credentials")
      .select("creds_data")
      .eq("session_key", sessionKey)
      .eq("state", 1)
      .maybeSingle();

    if (fetchError) {
      this.logger.error(
        `Error fetching creds for session ${sessionKey}`,
        fetchError
      );
      throw new Error(`Supabase auth load failed: ${fetchError.message}`);
    }

    const creds: AuthenticationCreds = existingCredsRow?.creds_data
      ? reviveBuffer(existingCredsRow.creds_data)
      : initAuthCreds();

    // 2. Función saveCreds invocada por el evento 'creds.update' de Baileys
    const saveCreds = async (): Promise<void> => {
      const serialized = JSON.parse(JSON.stringify(creds, BufferJSON.replacer));

      const { error } = await client.from("baileys_auth_credentials").upsert(
        {
          session_key: sessionKey,
          creds_data: serialized,
          state: 1,
        },
        { onConflict: "session_key" }
      );

      if (error) {
        this.logger.error(
          `Error saving creds for session ${sessionKey}`,
          error
        );
      }
    };

    // Si son credenciales nuevas, persistirlas inmediatamente
    if (!existingCredsRow) {
      await saveCreds();
    }

    // 3. Implementación de SignalKeyStore sobre la tabla baileys_auth_keys
    const state: AuthenticationState = {
      creds,
      keys: {
        get: async <T extends keyof SignalDataTypeMap>(
          type: T,
          ids: string[]
        ): Promise<{ [id: string]: SignalDataTypeMap[T] }> => {
          if (ids.length === 0) return {};

          const { data, error } = await client
            .from("baileys_auth_keys")
            .select("key_id, key_data")
            .eq("session_key", sessionKey)
            .eq("key_type", type)
            .eq("state", 1)
            .in("key_id", ids);

          if (error) {
            this.logger.error(
              `Error reading Signal keys (${type}) for ${sessionKey}`,
              error
            );
            return {};
          }

          const result: { [id: string]: SignalDataTypeMap[T] } = {};
          for (const row of data ?? []) {
            let parsed = reviveBuffer(row.key_data);
            if (type === "app-state-sync-key" && parsed) {
              parsed = proto.Message.AppStateSyncKeyData.fromObject(parsed);
            }
            result[row.key_id] = parsed;
          }

          return result;
        },

        set: async (data: SignalDataSet): Promise<void> => {
          const rowsToUpsert: Array<{
            session_key: string;
            key_type: string;
            key_id: string;
            key_data: unknown;
            state: number;
          }> = [];

          const keysToDelete: Array<{ type: string; id: string }> = [];

          for (const category of Object.keys(data) as Array<
            keyof SignalDataTypeMap
          >) {
            const categoryData = data[category];
            if (!categoryData) continue;

            for (const id of Object.keys(categoryData)) {
              const value = categoryData[id];
              if (value) {
                rowsToUpsert.push({
                  session_key: sessionKey,
                  key_type: category,
                  key_id: id,
                  key_data: JSON.parse(
                    JSON.stringify(value, BufferJSON.replacer)
                  ),
                  state: 1,
                });
              } else {
                keysToDelete.push({ type: category, id });
              }
            }
          }

          // Batch Upsert
          if (rowsToUpsert.length > 0) {
            const { error } = await client
              .from("baileys_auth_keys")
              .upsert(rowsToUpsert, {
                onConflict: "session_key,key_type,key_id",
              });
            if (error) {
              this.logger.error(
                `Error batch upserting Signal keys for ${sessionKey}`,
                error
              );
            }
          }

          // Soft Delete / Cleanup para llaves removidas por Baileys
          for (const item of keysToDelete) {
            await client
              .from("baileys_auth_keys")
              .delete()
              .eq("session_key", sessionKey)
              .eq("key_type", item.type)
              .eq("key_id", item.id);
          }
        },
      },
    };

    const clearAuthData = async (): Promise<void> => {
      await client
        .from("baileys_auth_keys")
        .delete()
        .eq("session_key", sessionKey);
      await client
        .from("baileys_auth_credentials")
        .delete()
        .eq("session_key", sessionKey);
    };

    return { state, saveCreds, clearAuthData };
  }
}
