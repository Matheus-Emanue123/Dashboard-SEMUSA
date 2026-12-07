import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

// Credenciais de um usuário do e-SUS Data (BR Cursos). Usadas só para a coleta em curso.
export class CredenciaisEsusDto {
  // Aceita com ou sem máscara; a plataforma recebe só os dígitos.
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value))
  @IsString()
  @Matches(/^\d{11}$/, { message: 'cpf deve ter 11 dígitos' })
  cpf: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  senha: string;
}
