import { ValueObject } from '@core/domain/value-object.base';

interface PhoneNumberProps {
  value: string;
}

export class PhoneNumberVO extends ValueObject<PhoneNumberProps> {
  private constructor(props: PhoneNumberProps) {
    super(props);
  }

  public static create(rawPhone: string): PhoneNumberVO {
    const cleaned = rawPhone.replace(/[^0-9]/g, '');
    if (cleaned.length < 8 || cleaned.length > 15) {
      throw new Error(`Invalid phone number format: ${rawPhone}`);
    }
    return new PhoneNumberVO({ value: cleaned });
  }

  public toJid(): string {
    return `${this.props.value}@s.whatsapp.net`;
  }

  get value(): string {
    return this.props.value;
  }
}
