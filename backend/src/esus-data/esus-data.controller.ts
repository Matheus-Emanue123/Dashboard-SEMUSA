import { BadGatewayException, BadRequestException, Body, ConflictException, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../auth/roles.decorator';
import { CredenciaisEsusDto } from './dto/credenciais-esus.dto';
import { CredenciaisInvalidasError } from './esus-data.client';
import { EsusDataService } from './esus-data.service';

@Controller('materno-infantil/esus-data')
export class EsusDataController {
  constructor(private readonly service: EsusDataService) {}

  // Faz login no e-SUS Data com o CPF/senha do formulário e coleta os indicadores de gestante e
  // criança. Limite baixo por minuto: cada chamada é uma tentativa de login na plataforma deles.
  @Post('sincronizar')
  @HttpCode(200)
  @Roles('OPERADOR', 'ADMIN')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async sincronizar(@Body() { cpf, senha }: CredenciaisEsusDto) {
    try {
      return await this.service.sincronizar(cpf, senha);
    } catch (e) {
      // 400 e não 401: um 401 daqui seria lido pelo front como sessão do dashboard expirada.
      if (e instanceof CredenciaisInvalidasError) throw new BadRequestException(e.message);
      const msg = (e as Error).message;
      if (msg.includes('em andamento')) throw new ConflictException(msg);
      throw new BadGatewayException(`Falha ao acessar o e-SUS Data: ${msg}`);
    }
  }
}
