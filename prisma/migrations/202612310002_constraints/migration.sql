BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE availability_slots ADD CHECK ("startTime" < "endTime"),
  ADD CONSTRAINT no_overlap EXCLUDE USING gist ("technicianId" WITH =, tsrange("startTime","endTime",'[)') WITH &&);
CREATE UNIQUE INDEX one_active_booking ON bookings ("availabilitySlotId") WHERE status NOT IN ('CANCELLED','DECLINED');
CREATE UNIQUE INDEX one_success ON payments ("bookingId") WHERE status='COMPLETED';
ALTER TABLE services ADD CHECK (price > 0), ADD UNIQUE (id,"technicianId");
ALTER TABLE availability_slots ADD UNIQUE (id,"technicianId");
ALTER TABLE bookings ADD CHECK ("totalAmount" > 0),
  ADD FOREIGN KEY ("serviceId","technicianId") REFERENCES services(id,"technicianId"),
  ADD FOREIGN KEY ("availabilitySlotId","technicianId") REFERENCES availability_slots(id,"technicianId"),
  ADD UNIQUE (id,"customerId","technicianId");
ALTER TABLE reviews ADD CHECK (rating BETWEEN 1 AND 5),
  ADD FOREIGN KEY ("bookingId","customerId","technicianId") REFERENCES bookings(id,"customerId","technicianId");
ALTER TABLE payments ADD CHECK (amount > 0);
COMMIT;
