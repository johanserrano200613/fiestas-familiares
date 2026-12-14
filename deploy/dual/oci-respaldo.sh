# Cargado por los scripts de respaldo. No cambia el estado de OCI al importarse.
oci_validar() {
  : "${FIESTAS_OCI_NAMESPACE:?Falta FIESTAS_OCI_NAMESPACE}"
  : "${FIESTAS_OCI_BUCKET:?Falta FIESTAS_OCI_BUCKET}"
  : "${FIESTAS_OCI_REGION:?Falta FIESTAS_OCI_REGION}"
  [[ "$FIESTAS_OCI_REGION" =~ ^[a-z][a-z0-9-]+$ ]]
  [[ "${FIESTAS_OCI_NEGOCIO:-}" =~ ^(tia|hermana)$ && "$FIESTAS_OCI_BUCKET" == *-"$FIESTAS_OCI_NEGOCIO" ]] || {
    echo "Usa un bucket dedicado con sufijo -tia o -hermana según el negocio." >&2; return 1;
  }
  case "${FIESTAS_OCI_AUTH:-instance_principal}" in
    instance_principal) ;;
    api_key) : "${FIESTAS_OCI_CONFIG_FILE:?Falta FIESTAS_OCI_CONFIG_FILE}"; [[ -r "$FIESTAS_OCI_CONFIG_FILE" ]] ;;
    *) return 1 ;;
  esac
  command -v oci >/dev/null
}
oci_respaldo() {
  local -a config=()
  local auth=${FIESTAS_OCI_AUTH:-instance_principal}
  if [[ "$auth" == api_key ]]; then
    config=(--config-file "$FIESTAS_OCI_CONFIG_FILE" --profile "${FIESTAS_OCI_PROFILE:-DEFAULT}")
  fi
  oci --auth "$auth" "${config[@]}" --region "$FIESTAS_OCI_REGION" --connection-timeout 20 --read-timeout 180 "$@"
}
oci_bucket_privado() {
  local visibilidad
  visibilidad=$(oci_respaldo os bucket get --namespace-name "$FIESTAS_OCI_NAMESPACE" --name "$FIESTAS_OCI_BUCKET" --query 'data."public-access-type"' --raw-output)
  [[ "$visibilidad" == NoPublicAccess ]] || { echo "Respaldo: el bucket no está configurado como privado." >&2; return 1; }
}
oci_metrica() {
  local metrica=$1 valor=$2 payload
  : "${FIESTAS_OCI_METRIC_COMPARTMENT:?Falta FIESTAS_OCI_METRIC_COMPARTMENT}"
  [[ "${FIESTAS_OCI_NEGOCIO:-}" =~ ^(tia|hermana)$ ]]
  payload=$(node -e '
    const [name,value]=process.argv.slice(1);
    const {FIESTAS_OCI_METRIC_COMPARTMENT:compartmentId,FIESTAS_OCI_NEGOCIO:negocio}=process.env;
    console.log(JSON.stringify([{compartmentId,namespace:"fiestas_backup",name,dimensions:{negocio},
      datapoints:[{timestamp:new Date().toISOString(),value:Number(value),count:1}]}]));
  ' "$metrica" "$valor")
  oci_respaldo monitoring metric-data post --endpoint "https://telemetry-ingestion.$FIESTAS_OCI_REGION.oraclecloud.com" --metric-data "$payload" >/dev/null
}
