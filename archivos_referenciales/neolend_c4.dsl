workspace "NeoLend" {
 model {
  sol = person "Solicitante"
  ana = person "Analista de riesgo"
  ges = person "Gestor de cobranza"
  inv = person "Inversionista"
  reg = person "Regulador"
  com = person "Comercio afiliado"
  adm = person "Administrador"
  buro = softwareSystem "Buro de credito (SOAP, IBM Z, 10 req/s)" "" "Externo"
  alt = softwareSystem "Servicios publicos, billeteras y e-commerce" "" "Externo"
  pagos = softwareSystem "Billeteras, bancos y corresponsales" "" "Externo"
  msg = softwareSystem "WhatsApp, SMS y email" "" "Externo"
  nl = softwareSystem "NeoLend" {
   app = container "App movil" "Solicitantes" "Flutter"
   web = container "Portal web" "Roles internos y externos" "React"
   gw = container "API Gateway" "JWT y roles"
   bus = container "Bus de eventos" "" "Kafka"
   ident = container "Identidad"
   db_ident = container "BD ident" "" "PostgreSQL" "BD"
   cred = container "Creditos (CQRS + Event Sourcing)"
   db_cred = container "BD cred" "" "PostgreSQL" "BD"
   scor = container "Scoring (blue/green)" {
    orq = component "Orquestador de scoring"
    cb = component "Adaptador buro" "Circuit breaker, cache, rate limit"
    modelo = component "Modelo ML" "Version blue/green"
    shap = component "Explicador SHAP"
    orq -> cb "Consulta"
    orq -> modelo "Evalua"
    orq -> shap "Explica"
   }
   db_scor = container "BD scor" "" "PostgreSQL" "BD"
   frau = container "Fraude (biometria local)"
   db_frau = container "BD frau" "" "PostgreSQL" "BD"
   dese = container "Desembolso"
   db_dese = container "BD dese" "" "PostgreSQL" "BD"
   cobr = container "Cobranza"
   db_cobr = container "BD cobr" "" "PostgreSQL" "BD"
   invs = container "Inversionistas"
   db_invs = container "BD invs" "" "PostgreSQL" "BD"
   educ = container "Educacion"
   db_educ = container "BD educ" "" "PostgreSQL" "BD"
   audi = container "Auditoria (firma digital)"
   db_audi = container "BD audi" "" "PostgreSQL" "BD"
  }
  sol -> app "Solicita y paga"
  ana -> web "Usa"
  ges -> web "Usa"
  inv -> web "Usa"
  reg -> web "Usa"
  com -> web "Usa"
  adm -> web "Usa"
  app -> gw "HTTPS"
  web -> gw "HTTPS"
  gw -> ident "REST"
  ident -> db_ident "Lee y escribe"
  gw -> cred "REST"
  cred -> db_cred "Lee y escribe"
  gw -> scor "REST"
  scor -> db_scor "Lee y escribe"
  gw -> frau "REST"
  frau -> db_frau "Lee y escribe"
  gw -> dese "REST"
  dese -> db_dese "Lee y escribe"
  gw -> cobr "REST"
  cobr -> db_cobr "Lee y escribe"
  gw -> invs "REST"
  invs -> db_invs "Lee y escribe"
  gw -> educ "REST"
  educ -> db_educ "Lee y escribe"
  gw -> audi "REST"
  audi -> db_audi "Lee y escribe"
  cred -> bus "Publica eventos"
  scor -> bus "Publica decisiones"
  bus -> scor "Entrega eventos"
  bus -> dese "Entrega eventos"
  bus -> cobr "Entrega eventos"
  bus -> invs "Entrega eventos"
  bus -> audi "Entrega eventos"
  cred -> frau "Verifica identidad"
  educ -> bus "Publica bonificaciones"
  cb -> buro "SOAP"
  orq -> alt "REST"
  dese -> pagos "Desembolsa"
  cobr -> msg "Recordatorios"
  cobr -> buro "Reporta mora"
  deploymentEnvironment "Produccion" {
   deploymentNode "Region A (activa, dentro del pais)" {
    deploymentNode "Kubernetes" {
     containerInstance gw
     containerInstance bus
     containerInstance ident
     containerInstance cred
     containerInstance scor
     containerInstance frau
     containerInstance dese
     containerInstance cobr
     containerInstance invs
     containerInstance educ
     containerInstance audi
    }
    deploymentNode "PostgreSQL replicado" {
     containerInstance db_ident
     containerInstance db_cred
     containerInstance db_scor
     containerInstance db_frau
     containerInstance db_dese
     containerInstance db_cobr
     containerInstance db_invs
     containerInstance db_educ
     containerInstance db_audi
    }
   }
   deploymentNode "Region B (activa, dentro del pais)" {
    deploymentNode "Kubernetes" {
     containerInstance gw
     containerInstance bus
     containerInstance ident
     containerInstance cred
     containerInstance scor
     containerInstance frau
     containerInstance dese
     containerInstance cobr
     containerInstance invs
     containerInstance educ
     containerInstance audi
    }
    deploymentNode "PostgreSQL replicado" {
     containerInstance db_ident
     containerInstance db_cred
     containerInstance db_scor
     containerInstance db_frau
     containerInstance db_dese
     containerInstance db_cobr
     containerInstance db_invs
     containerInstance db_educ
     containerInstance db_audi
    }
   }
  }
 }
 views {
  systemContext nl "C1" {
   include *
   autoLayout
  }
  container nl "C2" {
   include *
   autoLayout lr
  }
  component scor "C3" {
   include *
   autoLayout
  }
  deployment nl "Produccion" "Despliegue" {
   include *
   autoLayout
  }
  styles {
   element "Person" {
    shape person
   }
   element "BD" {
    shape cylinder
   }
  }
 }
}
