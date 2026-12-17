/**
 * stationOrder
 * ------------
 * Strict station order for Toolchain Trail: a station can only be opened once
 * every station before it is complete. The order is the level's own station
 * list; nothing here knows station names.
 *
 * @module stationOrder
 */

/**
 * The earlier station the student must finish before they can open this one,
 * or null when every earlier station is complete (the station is open).
 *
 * @param {string} stationId the station the student wants to open
 * @param {string[]} order station ids in the order they must be completed
 * @param {Set<string>} completedIds ids of the stations already verified
 * @returns {string|null}
 */
export function stationBlocking(stationId, order, completedIds) {
  const position = order.indexOf(stationId);
  const earlierStations = position === -1 ? [] : order.slice(0, position);
  return earlierStations.find((id) => !completedIds.has(id)) ?? null;
}
