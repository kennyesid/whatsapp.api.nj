import { Injectable, OnModuleInit, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

@Injectable()
export class SupabaseService implements OnModuleInit {
  private readonly logger = new Logger(SupabaseService.name);
  private client!: SupabaseClient<any, "whatsapp">;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit(): void {
    const url = this.configService.get<string>("SUPABASE_URL");
    const key = this.configService.get<string>("SUPABASE_KEY");

    if (!url || !key) {
      throw new Error(
        "SUPABASE_URL and SUPABASE_KEY environment variables must be defined"
      );
    }

    this.client = createClient<any, "whatsapp">(url, key, {
      db: { schema: "whatsapp" },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    this.logger.log("Supabase client initialized successfully");
  }

  getClient(): SupabaseClient<any, "whatsapp"> {
    return this.client;
  }
}
